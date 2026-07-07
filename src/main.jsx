import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import './styles.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const uid = () => Math.random().toString(36).slice(2, 10);
const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + uid();
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

function makeSingleMatches(players, raceTo, bracketSize = 'auto') {
  const playerNames = shuffle(players);
  const autoSize = Math.pow(2, Math.ceil(Math.log2(playerNames.length)));
  let size = bracketSize === 'auto' ? autoSize : Number(bracketSize);
  if (!size || size < playerNames.length) size = autoSize;

  // Build first round without freezing the page: pair real players with BYEs first,
  // then pair the remaining players. This avoids many BYE-vs-BYE blocks.
  const pairs = [];
  let byes = size - playerNames.length;
  while (byes > 0 && playerNames.length) {
    pairs.push([{ name: playerNames.shift() }, { name: 'BYE' }]);
    byes--;
  }
  while (playerNames.length) {
    pairs.push([{ name: playerNames.shift() || 'BYE' }, { name: playerNames.shift() || 'BYE' }]);
  }
  while (pairs.length < size / 2) pairs.push([{ name: 'BYE' }, { name: 'BYE' }]);
  const list = pairs.flat();
  const rounds = Math.log2(size);
  const matches = [];
  let matchNo = 1;
  for (let i = 0; i < size / 2; i++) {
    const p1 = list[i * 2].name;
    const p2 = list[i * 2 + 1].name;
    matches.push({ id: uid(), bracket: 'winners', round: 1, position: i, match_no: matchNo++, p1, p2, s1: '', s2: '', winner: p1 === 'BYE' ? p2 : p2 === 'BYE' ? p1 : '', status: p1 === 'BYE' || p2 === 'BYE' ? 'done' : 'pending', race_to: raceTo });
  }
  for (let r = 2; r <= rounds; r++) {
    const count = size / Math.pow(2, r);
    for (let i = 0; i < count; i++) matches.push({ id: uid(), bracket: 'winners', round: r, position: i, match_no: matchNo++, p1: 'TBD', p2: 'TBD', s1: '', s2: '', winner: '', status: 'pending', race_to: raceTo });
  }
  return autoAdvance(matches, 'single');
}

function makeDoubleMatches(players, raceTo, bracketSize = 'auto') {
  const matches = makeSingleMatches(players, raceTo, bracketSize).map(m => ({ ...m, bracket: 'winners' }));
  const maxRound = Math.max(...matches.map(m => m.round));
  let matchNo = Math.max(...matches.map(m => m.match_no)) + 1;
  for (let r = 1; r <= Math.max(1, maxRound * 2 - 2); r++) {
    const count = Math.max(1, Math.ceil(players.length / Math.pow(2, Math.ceil(r / 2) + 1)));
    for (let i = 0; i < count; i++) matches.push({ id: uid(), bracket: 'losers', round: r, position: i, match_no: matchNo++, p1: 'TBD', p2: 'TBD', s1: '', s2: '', winner: '', status: 'pending', race_to: raceTo });
  }
  matches.push({ id: uid(), bracket: 'grand', round: 1, position: 0, match_no: matchNo++, p1: 'TBD', p2: 'TBD', s1: '', s2: '', winner: '', status: 'pending', race_to: raceTo });
  return matches;
}

function putPlayer(match, player) {
  if (!player || player === 'BYE' || player === 'TBD') return { match, changed: false };
  if (match.p1 === player || match.p2 === player) return { match, changed: false };
  if (match.p1 === 'TBD' || match.p1 === '') return { match: { ...match, p1: player }, changed: true };
  if (match.p2 === 'TBD' || match.p2 === '') return { match: { ...match, p2: player }, changed: true };
  return { match, changed: false };
}

function applyPlayer(target, player) {
  const result = putPlayer(target, player);
  if (result.changed) Object.assign(target, result.match);
  return result.changed;
}

function firstOpenLosersMatch(copy, player) {
  return copy
    .filter(x => x.bracket === 'losers')
    .sort((a,b) => a.round - b.round || a.position - b.position)
    .find(x => ![x.p1, x.p2].includes(player) && (x.p1 === 'TBD' || x.p2 === 'TBD' || x.p1 === '' || x.p2 === ''));
}

function autoAdvance(matches, type) {
  let copy = matches.map(m => ({...m}));
  let loops = 0;
  let changed = true;

  while (changed && loops < 50) {
    changed = false;
    loops++;

    for (const m of copy) {
      if (m.status !== 'done' || !m.winner) continue;

      if (m.bracket === 'winners') {
        const next = copy.find(x => x.bracket === 'winners' && x.round === m.round + 1 && x.position === Math.floor(m.position / 2));
        if (next && applyPlayer(next, m.winner)) changed = true;

        if (type === 'double') {
          const loser = m.winner === m.p1 ? m.p2 : m.p1;
          if (loser && loser !== 'TBD' && loser !== 'BYE') {
            const lb = firstOpenLosersMatch(copy, loser);
            if (lb && applyPlayer(lb, loser)) changed = true;
          }
        }
      }

      if (m.bracket === 'losers') {
        const next = copy.find(x => x.bracket === 'losers' && x.round === m.round + 1 && x.position === Math.floor(m.position / 2));
        if (next && applyPlayer(next, m.winner)) changed = true;
      }
    }
  }

  const wf = copy.filter(x => x.bracket === 'winners').sort((a,b)=>b.round-a.round)[0];
  const lf = copy.filter(x => x.bracket === 'losers').sort((a,b)=>b.round-a.round)[0];
  const gf = copy.find(x => x.bracket === 'grand');
  if (gf) {
    if (wf?.winner) applyPlayer(gf, wf.winner);
    if (lf?.winner) applyPlayer(gf, lf.winner);
  }
  return copy;
}

function App() {
  const [route, setRoute] = useState(location.hash || '#/');
  const [tournaments, setTournaments] = useState([]);
  const [active, setActive] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => { const f=()=>setRoute(location.hash||'#/'); addEventListener('hashchange', f); return()=>removeEventListener('hashchange', f); }, []);
  useEffect(() => { loadTournaments(); }, []);
  useEffect(() => {
    if (!active?.id || !supabase) return;
    const ch = supabase.channel('matches-' + active.id).on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `tournament_id=eq.${active.id}` }, loadMatches).subscribe();
    return () => supabase.removeChannel(ch);
  }, [active?.id]);

  async function loadTournaments(){
    if(!supabase) return;
    const { data } = await supabase.from('tournaments').select('*').order('created_at', {ascending:false});
    setTournaments(data || []);
  }
  async function openTournament(slug){
    if(!supabase) return;
    setLoading(true);
    const { data:t } = await supabase.from('tournaments').select('*').eq('slug', slug).single();
    setActive(t); if(t) await loadMatches(t.id); setLoading(false);
  }
  async function loadMatches(id=active?.id){
    if(!supabase || !id) return;
    const { data } = await supabase.from('matches').select('*').eq('tournament_id', id).order('match_no');
    setMatches(data || []);
  }
  async function createTournament(e){
    e.preventDefault(); if(!supabase) return alert('Add Supabase env keys first.');
    const fd = new FormData(e.currentTarget);
    const names = fd.get('players').split('\n').map(x=>x.trim()).filter(Boolean);
    if(names.length < 4) return alert('Add at least 4 players');
    const type = fd.get('type'); const raceTo = Number(fd.get('raceTo') || 5); const bracketSize = fd.get('bracketSize') || 'auto';
    const slug = slugify(fd.get('name'));
    const admin_key = uid()+uid();
    const { data:t, error } = await supabase.from('tournaments').insert({ name: fd.get('name'), slug, type, race_to: raceTo, admin_key, status:'live' }).select().single();
    if(error) return alert(error.message);
    const newMatches = type === 'double' ? makeDoubleMatches(names, raceTo, bracketSize) : makeSingleMatches(names, raceTo, bracketSize);
    await supabase.from('matches').insert(newMatches.map(m => ({...m, tournament_id:t.id})));
    await loadTournaments(); location.hash = `#/admin/${slug}/${admin_key}`;
  }
  async function saveScore(match, s1, s2){
    s1 = Number(s1); s2 = Number(s2);
    if(Number.isNaN(s1)||Number.isNaN(s2) || match.p1==='TBD'||match.p2==='TBD') return;
    const winner = s1 > s2 ? match.p1 : match.p2;
    const updated = matches.map(m => m.id === match.id ? {...m, s1, s2, winner, status:'done'} : m);
    const advanced = autoAdvance(updated, active.type);
    setMatches(advanced);
    await supabase.from('matches').upsert(advanced.map(m => ({...m, tournament_id: active.id})));
  }
  const parts = route.replace('#/','').split('/');
  useEffect(()=>{ if(['t','admin'].includes(parts[0]) && parts[1]) openTournament(parts[1]); }, [route]);
  const isAdmin = parts[0] === 'admin' && active?.admin_key === parts[2];
  return <div className="app">
    <header><b>🎱 CueBracket Live</b><nav><a href="#/">Tournaments</a><a href="#/new">Create</a></nav></header>
    {!supabase && <div className="warning">Supabase keys missing. Add .env values before deploying.</div>}
    {route === '#/' && <TournamentList tournaments={tournaments}/>} 
    {route === '#/new' && <CreateForm onSubmit={createTournament}/>} 
    {['t','admin'].includes(parts[0]) && <TournamentPage active={active} matches={matches} isAdmin={isAdmin} loading={loading} saveScore={saveScore}/>} 
  </div>
}
function TournamentList({tournaments}){ return <main><h1>Live Tournaments</h1><div className="grid">{tournaments.map(t=><a className="card" href={`#/t/${t.slug}`} key={t.id}><h2>{t.name}</h2><p>{t.type} elimination · Race to {t.race_to}</p><span>{t.status}</span></a>)}</div><a className="btn" href="#/new">+ Create Tournament</a></main> }
function CreateForm({onSubmit}){ return <main><h1>Create Tournament</h1><form className="panel" onSubmit={onSubmit}><label>Name<input name="name" defaultValue="Kasarani Open" required/></label><label>Type<select name="type"><option value="single">Single Life</option><option value="double">Double Life</option></select></label><label>Race To<input name="raceTo" type="number" defaultValue="5" min="1"/></label><label>Bracket Number / Size<select name="bracketSize"><option value="auto">Auto</option><option value="4">4 Players</option><option value="8">8 Players</option><option value="16">16 Players</option><option value="32">32 Players</option><option value="64">64 Players</option><option value="128">128 Players</option></select></label><p className="hint">Pick Auto for normal use, or force 4/8/16/32/64/128 bracket slots.</p><label>Players<textarea name="players" rows="10" defaultValue={'Wicky\nGM\nSam\nBen\nCher\nMaina\nSt\nAlex'} /></label><button className="btn">Generate Random Draw</button></form></main> }
function TournamentPage({active,matches,isAdmin,loading,saveScore}){
 const [size,setSize]=useState('normal');
 if(loading) return <main>Loading...</main>; if(!active) return <main>Not found</main>;
 const groups = ['winners','losers','grand'];
 return <main><section className="hero"><h1>{active.name}</h1><p>{active.type} elimination · Race to {active.race_to}</p><p className="links">Public link: {location.origin}/#/t/{active.slug}</p>{isAdmin && <p className="links">Admin link: {location.href}</p>}<div className="toolbar"><span>Bracket size</span><button className={size==='compact'?'active':''} onClick={()=>setSize('compact')}>Compact</button><button className={size==='normal'?'active':''} onClick={()=>setSize('normal')}>Normal</button><button className={size==='large'?'active':''} onClick={()=>setSize('large')}>Large</button></div></section>{groups.map(g=><Bracket key={g} title={g==='grand'?'Grand Final':g==='winners'?'Winners Bracket':'Losers Bracket'} matches={matches.filter(m=>m.bracket===g)} isAdmin={isAdmin} saveScore={saveScore} size={size}/>)}</main>
}
function Bracket({title,matches,isAdmin,saveScore,size}){ if(!matches.length) return null; const rounds=[...new Set(matches.map(m=>m.round))].sort((a,b)=>a-b); return <section className="bracketSection"><div className="bracketTitle"><h2>{title}</h2><span>{matches.length} matches</span></div><div className={'bracket flow '+size}>{rounds.map(r=>{ const gap = Math.min(260, 18 * Math.pow(2, r)); const pad = Math.min(160, (r-1)*44); return <div className="round" style={{gap, paddingTop: pad}} key={r}><h3>{title==='Grand Final'?'Final':roundName(r, rounds.length)}</h3>{matches.filter(m=>m.round===r).sort((a,b)=>a.position-b.position).map(m=><Match key={m.id} match={m} isAdmin={isAdmin} saveScore={saveScore}/>)}</div>})}</div></section> }
function roundName(r,total){ if(total===1) return 'Final'; if(r===total) return 'Final'; if(r===total-1) return 'Semi Final'; if(r===total-2) return 'Quarter Final'; return `Round ${r}`; }
function Match({match,isAdmin,saveScore}){ const [a,setA]=useState(match.s1??''); const [b,setB]=useState(match.s2??''); useEffect(()=>{setA(match.s1??'');setB(match.s2??'')},[match.s1,match.s2]); const done=match.status==='done'; const waiting = match.p1==='TBD'||match.p2==='TBD'; return <div className={'match '+(done?'done ':'')+(waiting?'waiting':'')}><div className={match.winner===match.p1?'winner':''}><em>#{match.match_no}</em><span>{match.p1}</span>{isAdmin?<input value={a} onChange={e=>setA(e.target.value)} />:<b>{match.s1}</b>}</div><div className={match.winner===match.p2?'winner':''}><em>#{match.match_no}</em><span>{match.p2}</span>{isAdmin?<input value={b} onChange={e=>setB(e.target.value)} />:<b>{match.s2}</b>}</div>{isAdmin&&<button disabled={waiting} onClick={()=>saveScore(match,a,b)}>Save Score</button>}{done?<small>Winner: {match.winner}</small>:<small>{waiting?'Waiting for opponent':'Waiting for scores'}</small>}</div> }
createRoot(document.getElementById('root')).render(<App />);
