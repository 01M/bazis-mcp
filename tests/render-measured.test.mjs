import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { renderMeasured } from "../scripts/render-measured.mjs";

test("offline measured viewer safely renders a solid and handles orbit, zoom and front reset", () => {
  const id = "</script><script>throw 1</script>";
  const html = renderMeasured({
    width: 900, height: 600, depth: 300,
    boxes: [{ id, role: "panel", originMm: { x: 0, y: 0, z: 0 }, sizeMm: { x: 900, y: 18, z: 300 } }]
  });
  assert.equal(html.split("</script>").length, 2);
  const faces = [];
  const stage = { clientWidth: 1024, clientHeight: 768, setPointerCapture() {} };
  const scene = { style: {}, appendChild: node => faces.push(node) };
  const nodes = { scene, stage, front: {}, home: {}, dimensions: {}, plus: {}, minus: {} };
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1], {
    window: {}, document: { getElementById: key => nodes[key], createElement: () => ({ style: {} }) }
  });
  assert.equal(faces.length, 6);
  assert.ok(faces.every(f => f.title.startsWith(id)));
  assert.equal(faces[0].style.top, "282px");
  const initial = scene.style.transform;
  nodes.plus.onclick();
  assert.notEqual(scene.style.transform, initial);
  nodes.home.onclick();
  assert.equal(scene.style.transform, initial);
  stage.onpointerdown({ pointerId: 1, clientX: 0, clientY: 0 });
  stage.onpointermove({ pointerId: 1, clientX: 90, clientY: 90 });
  assert.match(scene.style.transform, /rotateY\(8deg\)/);
  nodes.front.onclick();
  assert.match(scene.style.transform, /rotateX\(0deg\) rotateY\(0deg\)/);
});
