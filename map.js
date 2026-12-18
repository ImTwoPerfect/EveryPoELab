const DAY = 86400000, $ = (id) => document.getElementById(id);
const today = () => Math.floor(Date.now() / DAY);
const iso = (seed) => new Date(seed * DAY).toISOString().slice(0, 10);
const FIRST = Date.parse('1980-01-01') / DAY; // earlier days use today's game data, so may not match what the game showed then
let seed = today(), tier = 4, rooms = [];

const FEATURES = { Argus: 'Argus', Gauntlet: 'Trap gauntlet', Payload: 'Escort gauntlet', Puzzle: 'Switch puzzle',
  Hidden: 'Darkshrine', SilverKey: 'Silver key', SilverDoorReward: 'Silver door', GoldKey: 'Golden key',
  GoldDoor: 'Golden door', GoldDoorModal: 'Golden door', Trinket: 'Forgotten Reliquary', SecretPassage: 'Secret passage' };
const words = (id) => id.replace(/(Normal|Cruel|Merciless|Endgame)?\d*$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
const has = (r, ...ids) => r.secrets.some((s) => ids.includes(s.id));

// Which of your icons stands for a room, most important first.
function iconFor(r) {
  if (r.izaro) return r.izaro === 3 ? 'skull_end' : 'skull';
  if (has(r, 'Trinket')) return 'ring';
  if (!r.secrets.length) return 'plain';
  if (has(r, 'GoldDoor', 'GoldDoorModal')) return 'golden_door';
  if (has(r, 'GoldKey')) return 'golden_key';
  if (has(r, 'SilverDoorReward')) return 'silver_door';
  if (has(r, 'SilverKey')) return 'silver_key';
  return 'plain';
}

const at = (r) => [89 + (r.slot * 4 + (r.index === 0 ? 0 : r.x)) * 91.6, 201 + (r.y - 1) * 105];
function add(tag, attrs, parent = $('map')) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return parent.appendChild(e);
}

// A connector made of your bar texture, tiled along the line between two rooms.
function connector(a, b) {
  const [x1, y1] = at(a), [x2, y2] = at(b);
  const g = add('g', { transform: `translate(${x1} ${y1}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI})` });
  add('rect', { y: -7, width: Math.hypot(x2 - x1, y2 - y1), height: 14, fill: 'url(#bar)', stroke: '#000', 'stroke-opacity': .6 }, g);
}

const pairKey = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
function steps() {
  const dist = [0], queue = [0];
  for (const i of queue)
    for (const l of rooms[i].links)
      if (l >= 0 && dist[l] === undefined) { dist[l] = dist[i] + 1; queue.push(l); }
  return dist;
}
// Can you get from a room to one matching `want` without going back through the golden door room?
function reaches(from, door, want, seen = new Set([door.index])) {
  const r = rooms[from];
  if (seen.has(from) || r.slot !== door.slot) return false;
  seen.add(from);
  return want(r) || (!r.izaro && r.links.some((l) => l >= 0 && reaches(l, door, want, seen)));
}
// What entering a room adds to the room count: Izaro rooms are free, and so is going back into a golden door room.
const isDoor = (r) => has(r, 'GoldDoor', 'GoldDoorModal');
const cost = (r, doors) => (r.izaro || (isDoor(r) && doors & (1 << r.slot)) ? 0 : 1);

// Cheapest route over (room, keys held, golden door rooms entered); ties go to the one with fewer moves.
// Without the key, a golden door room blocks the way on to Izaro, not the way to the key.
function walk(needKeys) {
  const goal = rooms.length - 1, queue = [{ i: 0, keys: 0, doors: 0, count: cost(rooms[0], 0), moves: 0 }], done = new Set();
  while (queue.length) {
    queue.sort((a, b) => a.count - b.count || a.moves - b.moves);
    const s = queue.shift(), r = rooms[s.i];
    if (s.i === goal) return s;
    const keys = s.keys | (has(r, 'GoldKey') ? 1 << r.slot : 0), doors = s.doors | (isDoor(r) ? 1 << r.slot : 0);
    const state = `${s.i}:${keys}:${doors}`;
    if (done.has(state)) continue;
    done.add(state);
    const locked = needKeys && isDoor(r) && !(keys & (1 << r.slot));
    for (const l of [...new Set(r.links)].sort((a, b) => a - b)) {
      if (l < 0) continue;
      if (locked && reaches(l, r, (x) => x.izaro) && !reaches(l, r, (x) => has(x, 'GoldKey'))) continue;
      queue.push({ i: l, keys, doors, count: s.count + cost(rooms[l], doors), moves: s.moves + 1, from: s });
    }
  }
}
function fastest() {
  const dist = steps(), path = new Set(), end = walk(true) ?? walk(false);
  for (let s = end; s.from; s = s.from) path.add(pairKey(s.i, s.from.i));
  return { dist, path, count: end.count };
}
const isPassage = (a, b) => a.secrets.some((s) => s.id === 'SecretPassage' && b.secrets.some((t) => t.id === s.id && t.number === s.number));

// Secret passages: straight dashed lines, as in the game, set to one side if the rooms are also joined normally.
function passageLines({ path }) {
  for (const a of rooms) for (const b of rooms.slice(a.index + 1)) {
    if (!isPassage(a, b)) continue;
    const [x1, y1] = at(a), [x2, y2] = at(b);
    const both = a.links.filter((l) => l === b.index).length > 1;
    const color = !both && path.has(pairKey(a.index, b.index)) ? '#ffe21f' : '#e4ece8';
    for (const [stroke, width] of [['#000', both ? 13 : 7], [color, both ? 10 : 4]]) // wider if a route line runs along it
      add('line', { x1, y1, x2, y2, stroke, 'stroke-width': width, 'stroke-dasharray': '8 6', 'pointer-events': 'none' });
  }
}

// Poelab style: a dot on the side of the room where the exit is, and a line to the room it leads to.
function exitLines({ dist, path }) {
  const layer = add('g', { 'pointer-events': 'none' }), dots = [];
  const pairs = [];
  for (const a of rooms) for (const l of new Set(a.links)) {
    if (l < 0) continue;
    const b = rooms[l];
    if (isPassage(a, b) && a.links.filter((x) => x === l).length === 1) continue; // drawn as a passage
    if (dist[a.index] < dist[l] || (dist[a.index] === dist[l] && a.index < l)) pairs.push([a, b]);
  }
  const onPath = (a, b) => path.has(pairKey(a.index, b.index));
  pairs.sort((p, q) => onPath(...p) - onPath(...q)); // yellow on top
  for (const [a, b] of pairs) {
    const [x1, y1] = at(a), [x2, y2] = at(b), color = onPath(a, b) ? '#ffe21f' : '#1593cf';
    const door = a.links.map((l, i) => (l === b.index ? a.doors?.[i] : undefined)).find((d) => d >= 0);
    // No exit data (or a link between sections): aim straight at the next room.
    const rad = door === undefined ? Math.atan2(y1 - y2, x2 - x1) : door * Math.PI / 180;
    const x = x1 + 32 * Math.cos(rad), y = y1 - 32 * Math.sin(rad);
    for (const [stroke, width] of [['#000', 6], [color, 3]])
      add('line', { x1: x, y1: y, x2, y2, stroke, 'stroke-width': width, 'stroke-linecap': 'round' }, layer);
    if (a.slot === b.slot) dots.push([x, y, color]);
  }
  for (const [cx, cy, fill] of dots) add('circle', { cx, cy, r: 6, fill, stroke: '#000', 'stroke-width': 1.5 }, layer);
}

function draw() {
  hide();
  $('map').replaceChildren();
  const bar = add('pattern', { id: 'bar', patternUnits: 'userSpaceOnUse', y: -7, width: 20, height: 14 }, add('defs', {}));
  add('image', { href: 'img/bar.png', width: 20, height: 14, preserveAspectRatio: 'none' }, bar);
  add('image', { href: 'img/panel.png', width: 1188, height: 400 });
  rooms = generate(seed, tier);

  for (const a of rooms) for (const b of rooms.slice(a.index + 1)) {
    if (a.links.filter((l) => l === b.index).length > (isPassage(a, b) ? 1 : 0)) connector(a, b);
  }

  const route = fastest();
  passageLines(route);

  const labels = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  labels.setAttribute('pointer-events', 'none');
  for (const r of rooms) {
    const [x, y] = at(r), icon = iconFor(r);
    const g = add('g', { class: 'room', tabindex: 0, 'aria-label': `Room ${r.index + 1}: ${r.name}` });
    add('image', { href: `img/${icon}.png`, x: x - 32, y: y - 32, width: 64, height: 64 }, g);
    // A second key or door in the same room gets a small icon of its own.
    [['golden_door', 'GoldDoor', 'GoldDoorModal'], ['golden_key', 'GoldKey'], ['silver_door', 'SilverDoorReward'], ['silver_key', 'SilverKey']]
      .filter(([img, ...ids]) => img !== icon && has(r, ...ids))
      .forEach(([img], i) => add('image', { href: `img/${img}.png`, x: x + 15, y: y - 36 + i * 24, width: 26, height: 26 }, g));
    add('circle', { cx: x, cy: y + 34, r: 10, fill: '#000' }, labels);
    add('text', { class: 'num', x, y: y + 39 }, labels).textContent = r.index + 1;
    const marks = [['A', '#f59a23', '#000', 'Argus'], ['D', '#d81f26', '#fff', 'Hidden'], ['G', '#1593cf', '#fff', 'Gauntlet', 'Payload'], ['P', '#1593cf', '#fff', 'Puzzle']]
      .filter(([, , , ...ids]) => has(r, ...ids));
    marks.forEach(([letter, fill, color], i) => {
      const mx = x + (i - (marks.length - 1) / 2) * 22;
      add('circle', { cx: mx, cy: y + 56, r: 10, fill }, labels);
      add('text', { class: 'num', x: mx, y: y + 61, style: `fill:${color};stroke:none` }, labels).textContent = letter;
    });
    g.onpointerenter = g.onfocus = g.onclick = () => show(r, g);
    g.onpointerleave = g.onblur = hide;
  }
  exitLines(route);
  $('map').appendChild(labels);
  summary(route.count);
  $('date').value = iso(seed);
  $('prev').disabled = seed <= FIRST;
  [...$('tiers').children].forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === tier));
}

// Every route through a section, from its first room to its Izaro room, as a list of lengths.
function routes(r, seen = [r.index]) {
  if (r.izaro) return [seen.length - 1]; // the Izaro room itself is not counted
  return [...new Set(r.links)].filter((l) => l >= 0 && !seen.includes(l) && rooms[l].slot === r.slot)
    .flatMap((l) => routes(rooms[l], [...seen, l]));
}

function summary(count) {
  const date = new Date(seed * DAY).toLocaleDateString('en-GB', { month: 'short', day: '2-digit', timeZone: 'UTC' }).split(' ').reverse().join(' ');
  $('title').textContent = `${['Normal', 'Cruel', 'Merciless', 'Eternal'][tier - 1]} ${date}`;
  const weapon = ['Two-handed mace', 'Sword and shield', 'Two swords'][tinyPick(tier * 0x13d + seed, 3)];
  const seen = new Set();
  const fights = rooms.filter((r) => r.izaro).map((r) => {
    const fresh = [...new Set(r.secrets.map((s) => words(s.id).replace('Power Pylons', 'Fonts')))].filter((n) => !seen.has(n));
    fresh.forEach((n) => seen.add(n));
    return `<li>${fresh.join(', ') || 'Nothing new'}</li>`;
  });
  const trials = rooms.flatMap((r) => r.secrets.filter((s) => ['Gauntlet', 'Payload', 'Puzzle'].includes(s.id))
    .map((s) => `<div>${r.index + 1} ${FEATURES[s.id]}</div>`));
  const shrines = rooms.filter((r) => has(r, 'Hidden')).map((r) => r.index + 1);
  $('side').innerHTML = `<h2>Izaro phases</h2><b>${weapon}</b><ol>${fights.join('')}</ol>
    <h2>Gauntlets/Puzzles</h2>${trials.join('') || 'None'}<h2>Darkshrines</h2>${shrines.join(', ') || 'None'}`;
  const lines = [];
  rooms.filter((r, i) => i === 0 || rooms[i - 1].izaro).forEach((start, i) => {
    const all = routes(start), best = Math.min(...all);
    if (rooms.some((r) => r.slot === i && has(r, 'GoldDoor', 'GoldDoorModal'))) return;
    if (all.length > 1) lines.push(`Section ${i + 1}: ${all.every((n) => n === best) ? 'all paths have the same length' : `shortest of ${all.length} paths is ${best} rooms`}`);
  });
  lines.unshift(`Fastest route is ${count} room visits`);
  lines.push(`${trials.length} gauntlets and puzzles, ${shrines.length} darkshrines`);
  $('notes').innerHTML = `<h2>Additional notes</h2>${lines.map((l) => `<div>${l}</div>`).join('')}`;
}

function show(r, node) {
  const list = (title, items) => (items.length ? `<h3>${title}</h3><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');
  const points = r.secrets.filter((s) => FEATURES[s.id]).map((s) => FEATURES[s.id]);
  const trial = r.secrets.filter((s) => !FEATURES[s.id]).map((s) => words(s.id));
  const tip = $('tip');
  tip.innerHTML = `<h2>${r.index + 1}. ${r.name ?? 'Unknown room'}</h2>`
    + (r.izaro ? `<div>Izaro, fight ${r.izaro} of 3</div>` : '')
    + list('Points of interest', points) + list(r.izaro ? 'Trial mechanics' : 'Other secrets', trial)
    + (r.secrets.length ? '' : '<div>No secrets here</div>');
  tip.hidden = false;
  const box = node.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const left = box.right + 10 + w < innerWidth ? box.right + 10 : box.left - w - 10;
  tip.style.left = Math.max(8, left) + 'px';
  tip.style.top = Math.max(8, Math.min(box.top, innerHeight - h - 8)) + 'px';
}
function hide() { $('tip').hidden = true; }

['Normal', 'Cruel', 'Merciless', 'Eternal'].forEach((name, i) => {
  const b = $('tiers').appendChild(document.createElement('button'));
  b.innerHTML = `<img src="images/${['normal', 'cruel', 'merc', 'uber'][i]}.png" alt="">${name}`;
  b.onclick = () => { tier = i + 1; draw(); };
});
const go = (s) => { seed = Math.max(FIRST, s); draw(); };
$('date').min = iso(FIRST);
$('date').onchange = (e) => e.target.value && go(Date.parse(e.target.value) / DAY);
$('prev').onclick = () => go(seed - 1);
$('next').onclick = () => go(seed + 1);
$('today').onclick = () => go(today());
addEventListener('scroll', hide, true);
draw();
