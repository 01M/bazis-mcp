// A review aid only. The measured plan remains the source of all geometry.
function viewer(plan) {
  const { width, height, depth } = plan;
  const byId = id => document.getElementById(id);
  const scene = byId("scene");
  const stage = byId("stage");
  byId("dimensions").textContent = [width, height, depth].join(" × ") + " мм";

  // CSS uses Y down. Place all six faces about the centre of each box.
  for (const { id, role, originMm: o, sizeMm: s } of plan.boxes) {
    const x = o.x + s.x / 2 - width / 2;
    const y = height / 2 - o.y - s.y / 2;
    const z = o.z + s.z / 2 - depth / 2;
    function face(w, h, offset, rotation, shade) {
      const node = document.createElement("div");
      node.className = "face " + role;
      node.title = id + " · " + [s.x, s.y, s.z].join(" × ") + " мм";
      Object.assign(node.style, {
        width: w + "px", height: h + "px",
        left: x - w / 2 + "px", top: y - h / 2 + "px",
        transform: "translateZ(" + z + "px) " + rotation + " translateZ(" + offset / 2 + "px)",
        backgroundImage: "linear-gradient(#102838" + shade + ",#102838" + shade + ")"
      });
      scene.appendChild(node);
    }
    for (const sign of [-1, 1]) {
      face(s.x, s.y, s.z, sign === 1 ? "rotateY(0deg)" : "rotateY(180deg)", "00");
      face(s.z, s.y, s.x, "rotateY(" + 90 * sign + "deg)", "44");
      face(s.x, s.z, s.y, "rotateX(" + 90 * sign + "deg)", "22");
    }
  }

  let yaw, pitch, zoom, drag;
  function draw() {
    const a = yaw * Math.PI / 180;
    const b = pitch * Math.PI / 180;
    const projectedWidth = width * Math.abs(Math.cos(a)) + depth * Math.abs(Math.sin(a));
    const projectedDepth = width * Math.abs(Math.sin(a)) + depth * Math.abs(Math.cos(a));
    const projectedHeight = height * Math.cos(b) + projectedDepth * Math.abs(Math.sin(b));
    const fit = 0.88 * Math.min(stage.clientWidth / projectedWidth, stage.clientHeight / projectedHeight);
    scene.style.transform = "scale3d(" + [fit * zoom, fit * zoom, fit * zoom].join(",") +
      ") rotateX(" + pitch + "deg) rotateY(" + yaw + "deg)";
  }
  function reset(front) {
    yaw = front ? 0 : -22;
    pitch = front ? 0 : -14;
    zoom = 1;
    draw();
  }
  function magnify(ratio) {
    zoom = Math.min(8, Math.max(0.25, zoom * ratio));
    draw();
  }
  byId("front").onclick = () => reset(true);
  byId("home").onclick = () => reset(false);
  byId("plus").onclick = () => magnify(1.2);
  byId("minus").onclick = () => magnify(1 / 1.2);
  stage.onwheel = e => {
    e.preventDefault();
    magnify(e.deltaY < 0 ? 1.1 : 1 / 1.1);
  };
  stage.onpointerdown = e => {
    stage.setPointerCapture(e.pointerId);
    drag = e;
  };
  stage.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    yaw += (e.clientX - drag.clientX) / 3;
    pitch = Math.max(-89, Math.min(89, pitch - (e.clientY - drag.clientY) / 3));
    drag = e;
    draw();
  };
  stage.onlostpointercapture = () => { drag = undefined; };
  window.onresize = draw;
  reset(false);
}

export function renderMeasured(plan) {
  const labels={datumUnknown:'Нет общей высотной отметки',outsideRange:'Зазор вне допуска',
    withinRange:'Зазор в пределах диапазона',assumed:'Размеры приняты условно',closed:'Цепь замкнута',
    overrun:'Превышение',unallocated:'Остаток',frontEnvelope:'Зона фасада',frontUnknown:'Передняя зона не определена'};
  const row=text=>'<li>'+text.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</li>';
  const rows=(plan.constraints??[]).map(c=>{
    const n=c.residualMm??c.gapMm??c.offsetMm;
    const text=c.id+' — '+labels[c.status]+(n==null?'':' · '+n+' мм');
    return row(text);
  }).join('')+(plan.unresolved??[]).map(id=>row(id+' — размеры зоны требуют уточнения')).join('')+
    (plan.transfer??[]).map(t=>row(t.id+' — '+(t.nominalBoundsMatch?'габариты панелей совпали с расчётом':
      t.deltas.map(d=>d.id+' '+d.axis.toUpperCase()+' (мин./макс.) '+d.minDeltaMm+' / '+d.maxDeltaMm+' мм').join(', ')))).join('');
  const { width, height, depth, boxes } = plan;
  const data = JSON.stringify({ width, height, depth, boxes }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Компоновка · Эскиз</title>
<style>
body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#f6f5ef;color:#18323a;font:16px system-ui}
header,footer,nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,footer{padding:16px 4vw;background:#fff}
nav{margin-left:auto;gap:6px}
button{font:inherit;color:inherit;cursor:pointer;background:#edf3f2;border:0;border-radius:6px;padding:8px 14px}
button:hover{background:#d6e8e4}
#stage{flex:1;overflow:hidden;position:relative;touch-action:none;cursor:grab;user-select:none}
#stage:active{cursor:grabbing}
#scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}
.face{position:absolute;box-sizing:border-box;backface-visibility:hidden;border:2px solid #27494f;background-color:#83b8af}
.unresolved{background-color:#f5c27b}
.reserve{background-color:#b9c3cf}
span{padding:4px 8px;border-radius:4px}
footer{font-size:14px}
</style>
<header><strong>Эскиз · Не для изготовления</strong><div id="dimensions"></div>
<nav><button id="front">Спереди</button><button id="home">Сбросить</button>
<button id="minus" aria-label="Уменьшить">−</button><button id="plus" aria-label="Увеличить">+</button></nav></header>
<main id="stage"><div id="scene"></div></main>
${rows?'<details style="padding:8px 4vw;max-height:30vh;overflow:auto"><summary>Проверка размеров</summary><ul>'+rows+'</ul></details>':''}
<footer><span class="unresolved">Конструкция не определена</span><span class="reserve">Резерв</span>
Вращайте мышью или пальцем. Сверка с расчётом не подтверждает перенос в БАЗИС.</footer>
<script>(${viewer.toString()})(${data})</script></html>`;
}
