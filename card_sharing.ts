import { randomBytes, createHash } from 'node:crypto';
import type { Express } from 'express';

const recipients = ['admin', 'moderator', 'user'] as const;
type Recipient = typeof recipients[number];
type Role = Recipient | 'developer';
type Snapshot = {topFields: Record<string, unknown>; rows: unknown[]};
export type CardDrafts = Record<string, Partial<Record<Role, Snapshot>>>;
export type SharedCards = Record<string, Partial<Record<Recipient, {snapshot: Snapshot; sentAt: string}>>>;

// Public card fields only. Do not include internal metadata, locks, or archived versions.
function sharedPreview(source?: Snapshot | null) {
  if (!source?.topFields || !Array.isArray(source.rows)) return null;
  const scalar = (v:unknown) => typeof v==='string'||typeof v==='number' ? v : '';
  const fields=['fuelStart','fuelReceived','fuelSpent','savedFuelLeft','adblueStart','adblueReceived','savedAdblueLeft','odo1','odo2','armoredBzDistance','gyurzaBzKm'];
  const topFields: Record<string, unknown> = Object.fromEntries(fields.filter(k=>source.topFields[k]!=null).map(k=>[k,scalar(source.topFields[k])]));
  for(const field of ['armoredBzManual','gyurzaBzManual']){
    if(typeof source.topFields[field]==='boolean')topFields[field]=source.topFields[field] as boolean;
  }
  // Preserve only opening-override flags needed to calculate the same balances.
  const manual=source.topFields.manualOpening as Record<string,unknown>|undefined;
  if(manual&&typeof manual==='object'){
    const flags=Object.fromEntries(['fuelStart','odo1'].filter(k=>manual[k]===true).map(k=>[k,true]));
    if(Object.keys(flags).length)topFields.manualOpening=flags;
  }
  const rows=source.rows.map((row:any)=>{
    const reading=scalar(row?.driverOdometer);
    const day=scalar(row?.routeDay);
    const manual=scalar(row?.driverManualTotal);
    return {
      name:scalar(row?.name),time:scalar(row?.time),
      ...(String(day).trim()?{routeDay:day}:{}),
      inputs:Array.isArray(row?.inputs)?row.inputs.slice(0,10).map(scalar):[],
      // Absence is significant. A fabricated empty manual value can replace
      // an otherwise complete route total when the receiving card calculates.
      ...(String(reading).trim()?{driverOdometer:reading}:{}),
      ...(String(reading).trim() && row?.driverManualTotal != null?{driverManualTotal:manual}:{}),
      ...(row?.km != null?{km:scalar(row.km)}:{})
    };
  });
  return {topFields,rows};
}

export function installCardSharing(app: Express, storage: {
  developerSessions?: {has:(digest:string)=>boolean; set:(digest:string,active:boolean)=>Promise<void>};
  transfer?: (id:string,period:string,card:Snapshot,note:string)=>Promise<void>;
  developerSync?: (body: {cards: Record<string,Snapshot>; device: string; calculator?: Record<string,unknown>; since?: string}) => Promise<unknown>;
  read: (carId: string, period: string) => Promise<{drafts: CardDrafts; shared: SharedCards; legacyDraft?: Snapshot | null}>;
  change: (update: (data: {drafts: CardDrafts; shared: SharedCards}) => void) => Promise<void>;
}) {
  const sessions = new Map<string, {role: Exclude<Role, 'user'>; expires: number}>();
  const digest = (token:string) => createHash('sha256').update(token).digest('hex');
  function lookup(token:unknown) {
    if(typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))return;
    if(storage.developerSessions?.has(digest(token)))return {role:'developer' as const,expires:Infinity};
    return sessions.get(token);
  }
  const path = '/api/vehicle-cards/:carId/:period';

  app.use('/api/vehicle-cards', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.post('/api/vehicle-cards/session', (req,res) => {
    const auth=lookup(req.body?.session);
    if(!auth || auth.expires<=Date.now())return void res.sendStatus(401);
    res.json({ok:true,role:auth.role});
  });
  app.post('/api/vehicle-cards/logout', async (req,res) => {
    const token=req.body?.session;
    try {
      if(lookup(token)?.role==='developer' && storage.developerSessions)
        await storage.developerSessions.set(digest(token),false);
      sessions.delete(token);
      res.sendStatus(204);
    } catch { res.sendStatus(503); }
  });
  app.post('/api/vehicle-cards/developer-sync', async (req,res) => {
    const {session, device, cards = {}, calculator, since} = req.body ?? {};
    const auth = lookup(session);
    if (!auth || auth.expires <= Date.now()) return void res.sendStatus(401);
    if (auth.role !== 'developer') return void res.sendStatus(403);
    if (!storage.developerSync) return void res.sendStatus(503);
    if (typeof device !== 'string' || !/^[a-f0-9-]{32,36}$/.test(device) ||
        !cards || typeof cards !== 'object' || Array.isArray(cards) || Object.keys(cards).length > 50 ||
        Object.entries(cards).some(([id, value]) => {
          const card = value as Snapshot;
          return !/^\d{1,12}:\d{1,2}\.\d{1,2}(?:\.\d{4})?-\d{1,2}\.\d{1,2}(?:\.\d{4})?$/.test(id)
            || !card?.topFields || typeof card.topFields !== 'object' || Array.isArray(card.topFields)
            || !Array.isArray(card.rows) || card.rows.length > 1000 || JSON.stringify(card).length > 500000;
        }) || (calculator !== undefined && (!Array.isArray(calculator?.rows) || calculator.rows.length !== 10 ||
          JSON.stringify(calculator).length > 100000))) return void res.sendStatus(400);
    try { res.json(await storage.developerSync({cards,device,calculator,since})); }
    catch { res.sendStatus(503); }
  });

  app.post(path, async (req, res) => {
    const {carId, period} = req.params;
    if (!/^\d{1,12}$/.test(carId) || !/^\d{1,2}\.\d{1,2}(?:\.\d{4})?-\d{1,2}\.\d{1,2}(?:\.\d{4})?$/.test(period)) {
      res.sendStatus(400);
      return;
    }
    const {action, session, recipient, snapshot, viewRole, baseVersion} = req.body ?? {};
    const authenticated = lookup(session);
    if (session && (!authenticated || authenticated.expires <= Date.now())) {
      res.sendStatus(401);
      return;
    }
    const authenticatedRole = authenticated?.role ?? 'user';
    const role: Role = authenticatedRole === 'developer' && recipients.includes(viewRole)
      ? viewRole : authenticatedRole;
    const key = carId + ':' + period;
    const version = (value: unknown) => createHash('sha256').update(JSON.stringify(value ?? null)).digest('hex');
    const current = (data: {drafts: CardDrafts; shared: SharedCards}) =>
      data.drafts[key]?.[role] ?? (role !== 'developer' ? data.shared[key]?.[role]?.snapshot : null) ?? null;
    try {
      if (action === 'read') {
        const {drafts, shared, legacyDraft} = await storage.read(carId, period);
        // A preview is read-only; the recipient's write version stays isolated.
        const own = current({drafts, shared});
        const payload = {
          ...(role !== 'developer' && req.body.includeDeveloperView === true
            ? {developerView: sharedPreview(drafts[key]?.developer ?? legacyDraft)} : {}),
          draft: own ?? (role === 'developer' ? legacyDraft ?? null : null),
          version: version(own),
        };
        if(role !== 'developer' && req.body.includeDeveloperView === true){
          const viewVersion=version(payload);
          if(req.body.knownViewVersion===viewVersion){res.json({notModified:true,viewVersion});return;}
          res.json({...payload,viewVersion});return;
        }
        res.json(payload);
      } else if (action === 'save' || action === 'transfer') {
        if(action==='transfer' && (role!=='developer'||!storage.transfer))return void res.sendStatus(403);
        if (!snapshot || !snapshot.topFields || typeof snapshot.topFields !== 'object' ||
            Array.isArray(snapshot.topFields) || !Array.isArray(snapshot.rows) ||
            snapshot.rows.length > 1000 || JSON.stringify(snapshot).length > 500_000) {
          res.sendStatus(400);
          return;
        }
        if(action==='transfer'){
          await storage.transfer!(carId,period,snapshot,String(req.body.note??'').slice(0,2000));
          res.json({ok:true,transferred:true,version:version(snapshot)});
          return;
        }
        let conflict = false;
        await storage.change(data => {
          if (baseVersion !== version(current(data))) { conflict = true; return; }
          const {drafts} = data;
          (drafts[key] ??= {})[role] = snapshot;
        });
        if (conflict) res.status(409).json({error:'card_conflict'});
        else res.json({ok: true, version: version(snapshot)});
      } else if (action === 'send') {
        if (role !== 'developer') {
          res.sendStatus(403);
          return;
        }
        if (!recipients.includes(recipient)) {
          res.sendStatus(400);
          return;
        }
        let sent = false;
        await storage.change(({drafts, shared}) => {
          const draft = drafts[key]?.developer;
          if (!draft) return;
          (shared[key] ??= {})[recipient as Recipient] = {
            snapshot: structuredClone(draft), sentAt: new Date().toISOString(),
          };
          (drafts[key] ??= {})[recipient as Recipient] = structuredClone(draft);
          sent = true;
        });
        if (sent) res.json({ok: true});
        else res.sendStatus(404);
      } else {
        res.sendStatus(400);
      }
    } catch {
      res.sendStatus(503);
    }
  });

  return (role: Exclude<Role, 'user'>) => {
    const now = Date.now();
    for (const [token, session] of sessions) {
      if (session.expires <= now) sessions.delete(token);
    }
    const token = randomBytes(32).toString('hex');
    if(role==='developer' && storage.developerSessions)
      return storage.developerSessions.set(digest(token),true).then(()=>token);
    sessions.set(token, {role, expires: role==='developer'?Infinity:now + 8 * 60 * 60 * 1000});
    return token;
  };
}
