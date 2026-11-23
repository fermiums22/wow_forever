"use strict";
const el = id => document.getElementById(id);
const sessions = new Map();
let disk = [], page = 0, generation = 0, notice = "";
const pageSize = 150;

function readSessions(text) {
  const data = new Map();
  for (const match of text.matchAll(/"(BGR1\|[^"\r\n]*)"/g)) {
    const [, id, wall, ms, kind, a, b] = match[1].split("|");
    if (!id || !Number.isFinite(+wall) || !Number.isFinite(+ms)) continue;
    if (!data.has(id)) data.set(id, {wall:+wall, rows:[]});
    data.get(id).rows.push({ms:+ms, kind, a, b});
  }
  return data;
}

// Combat log timestamps use the local clock on the computer that wrote them.
function combatLine(line, year, ids) {
  const m = line.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+(\d+):(\d+):(\d+)\.(\d+)(?:\s+[+-]\d+)?\s+(.+)$/);
  if (!m) return;
  const payload = m[8];
  const fields = payload.match(/"(?:[^"]|"")*"|[^,]+/g);
  if (!fields || !(ids.has(fields[1]) || ids.has(fields[5]))) return;
  let y = m[3] ? +m[3] : year;
  if (y < 100) y += 2000;
  const stamp = new Date(y,+m[1]-1,+m[2],+m[4],+m[5],+m[6],+(m[7]+"00").slice(0,3)).getTime();
  return {stamp,kind:fields[0],a:(fields[2] || "")+" → "+(fields[6] || ""),b:fields.slice(9).join(",")};
}

function selected() { return sessions.get(el("session").value); }
function display() {
  const s = selected();
  if (!s) { el("out").textContent = "Выберите файл записи."; return; }
  const start = +el("episode").value || 0;
  const end = el("episode").value === "" ? Infinity : start + 45000;
  const filter = el("query").value.toLowerCase();
  const shift = +el("offset").value * 1000;
  const rows = s.rows.concat(disk.map(r => ({...r, ms:r.stamp-s.wall*1000+shift})))
    .filter(r => r.ms >= start-1000 && r.ms <= end && r.ms <= s.rows[s.rows.length-1].ms+1000)
    .sort((a,b) => a.ms-b.ms)
    .map(r => (r.ms/1000).toFixed(3).padStart(9)+"  "+[r.kind,r.a,r.b].join("  "))
    .filter(line => line.toLowerCase().includes(filter));
  const pages = Math.max(1,Math.ceil(rows.length/pageSize));
  page = Math.min(Math.max(page,0),pages-1);
  el("out").textContent = rows.slice(page*pageSize,(page+1)*pageSize).join("\n") || "Нет событий.";
  el("status").textContent = rows.length+" событий · страница "+(page+1)+"/"+pages+" · "+notice;
}

async function loadDisk() {
  const token = ++generation, s = selected();
  disk = []; page = 0; notice = ""; display();
  if (!s) return;
  const ids = new Set(s.rows.filter(r => ["UNIT_player","UNIT_pet"].includes(r.kind) && r.b && !["?","-"].includes(r.b)).map(r => r.b));
  const found = [];
  const keys = Array.from(ids);
  for (const file of el("logs").files) {
    notice = "читается "+file.name; display();
    const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
    let tail = "";
    function take(line) {
      if (!keys.some(key => line.includes(key))) return;
      const row = combatLine(line,new Date(s.wall*1000).getFullYear(),ids);
      if (row && Math.abs(row.stamp-s.wall*1000) <= s.rows[s.rows.length-1].ms+3600000) found.push(row);
    }
    while (true) {
      const {value,done} = await reader.read();
      if (token !== generation) { await reader.cancel(); return; }
      if (done) break;
      const lines = (tail+value).split("\n"); tail = lines.pop(); lines.forEach(take);
    }
    if (tail) take(tail);
  }
  if (token !== generation) return;
  disk = found; notice = "строк журнала боя в окрестности сессии: "+disk.length; display();
}

function changeSession() {
  const s = selected(), menu = el("episode");
  menu.replaceChildren(new Option("Вся сессия",""));
  if (s) for (const r of s.rows) {
    if (["PLAYER_REGEN_DISABLED","PLAYER_DEAD","MARK"].includes(r.kind))
      menu.add(new Option((r.ms/1000).toFixed(1)+" с · "+r.kind+" "+r.a,Math.max(0,r.ms-15000)));
  }
  loadDisk().catch(e => { notice = e.message; display(); });
}
el("db").onchange = async () => {
  const file = el("db").files[0]; if (!file) return;
  const data = readSessions(await file.text());
  sessions.clear(); el("session").replaceChildren();
  for (const [id,s] of data) {
    sessions.set(id,s);
    const player = s.rows.find(r => r.kind === "UNIT_player");
    const last = s.rows[s.rows.length-1];
    const duration = Math.floor(last.ms/60000)+" мин";
    const ending = last.kind === "STOP" ? "" : " · без отметки конца";
    const label = [new Date(s.wall*1000).toLocaleString(), player?.a || "?", duration].join(" · ");
    el("session").add(new Option(label+ending,id));
  }
  if (data.size) el("session").selectedIndex = data.size-1;
  changeSession();
};
el("logs").onchange = changeSession; el("session").onchange = changeSession;
for (const id of ["episode","offset","query"]) el(id).oninput = () => {page=0; display();};
el("prev").onclick = () => {page--;display();}; el("next").onclick = () => {page++;display();};
display();
