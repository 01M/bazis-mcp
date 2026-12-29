// Maximum design reveal accepted by the cabinet schema, not a GOST limit.
export const MAX_FRONT_GAP_MM = 20;

// Legacy gap describes both planes. A separate CAD datum is meaningful
// only with an explicit positive service clearance, in whole micrometres.
export function doorGaps(d) {
  const {modelGapMm,workingGapMm,gapMm}=d??{};
  if (modelGapMm===undefined && workingGapMm===undefined) {
    const gap=gapMm===undefined?2:gapMm;
    if (!Number.isFinite(gap) || gap<=0 || gap>MAX_FRONT_GAP_MM) throw Error('Invalid physical door gap');
    return {modelGapMm:gap,workingGapMm:gap};
  }
  if (gapMm!==undefined || ![0,2,3].includes(modelGapMm) ||
      !Number.isFinite(workingGapMm) || workingGapMm<2 || workingGapMm>3.1 ||
      Math.round(workingGapMm*1000)/1000!==workingGapMm || d.mode==='overlay-lift')
    throw Error('Invalid modelGapMm / workingGapMm pair');
  return {modelGapMm,workingGapMm};
}

export function doorSpecFor(asm,door) {
  const section=panelSemantics(door).sectionId;
  return section?asm.spec?.sections?.find(s=>s.id===section)?.doors:asm.spec?.doors;
}

// The generated part names form a wire format at the legacy boundary.
// Inside a measured recipe, consumers use roles and exact owners.
const drawerParts = [
  ['side-left','drawer-side'], ['side-right','drawer-side'], ['front','drawer-front'],
  ['back','drawer-back'], ['bottom','drawer-bottom'], ['facade','drawer-facade']
];

export function drawerSlots(spec) {
  const slots = new Map();
  function add(drawers, sectionId) {
    for (const {id,front,boxBottomYmm} of drawers ?? []) {
      for (const [part,role] of drawerParts) {
        // Historical partial transfers lack box dimensions. A parametric
        // drawer without a front doesn't reserve a section door's ID.
        if (part === 'facade' && boxBottomYmm !== undefined && !front) continue;
        const key = id + '-' + part;
        if (slots.has(key)) throw Error('Duplicate drawer owner: ' + id);
        slots.set(key, {role,drawerId:id,...(sectionId ? {sectionId} : {})});
      }
    }
  }
  add(spec?.drawers);
  for (const section of spec?.sections ?? []) add(section.drawers,section.id);
  return slots;
}

// Only raw placements and role-less historical inputs need decoding. A declared
// drawer owns its exact slots even if its ID is "door-left" or "shelf".
export function decodePanelSlot(panelId, slots) {
  if (typeof panelId !== 'string') return {role:'panel'};
  const drawer = slots?.get(panelId);
  if (drawer) return drawer;
  if (['rail-front','rail-rear','rail-upright','dishwasher-facade'].includes(panelId)) return {role:panelId};
  if (/^appliance-support-\d+$/.test(panelId)) return {role:'appliance-support'};
  if (/^stack-back-\d+$/.test(panelId)) return {role:'stack-back'};
  if (['top','bottom','plinth','back','countertop'].includes(panelId)) return {role:panelId};
  if (/^side-(left|right)$/.test(panelId)) return {role:'side'};
  if (/^filler-(left|right)$/.test(panelId)) return {role:'filler'};
  if (/^corner-(filler|plinth|support)$/.test(panelId)) return {role:panelId};
  if (/^partition-\d+$/.test(panelId)) return {role:'partition'};
  const shelf = /^(?:section-([a-z][a-z0-9-]{0,15})-)?shelf-(\d+)$/.exec(panelId);
  if (shelf) return {role:'shelf',...(shelf[1] ? {sectionId:shelf[1]} : {})};
  const door = /^door-(left|right|top)(?:-([a-z][a-z0-9-]{0,15}))?$/.exec(panelId);
  if (door) return {role:'door',hingeSide:door[1],...(door[2] ? {sectionId:door[2]} : {})};
  for (const [suffix,role] of drawerParts) {
    // A standalone legacy runner may provide only its two mounting panels.
    // These have a physical role but no declared moving drawer.
    if (panelId.endsWith('-'+suffix)) return {role};
  }
  return {role:'panel'};
}

export function panelSemantics(panel, slots) {
  return panel.role === undefined ? decodePanelSlot(panel.panelId, slots) : panel;
}

// Shared Russian vocabulary. Historical drawing captions stay unnumbered.
export function panelRoleLabel(panelId, role, hinge) {
  const hand=panelId.endsWith('-left')?'левая':panelId.endsWith('-right')?'правая':'';
  const doors={top:'Фасад подъёмный',left:'Фасад левый',right:'Фасад правый'};
  return ({side:'Боковина '+hand,top:'Верхняя панель',bottom:'Дно',back:'Задняя стенка',
    partition:'Перегородка',shelf:'Полка',countertop:'Столешница',plinth:'Цоколь',
    'rail-front':'Царга передняя','rail-rear':'Царга задняя','rail-upright':'Царга задняя вертикальная',
    'appliance-support':'Полка несущая','stack-back':'Задник отсека','dishwasher-facade':'Фасад ПММ',
    filler:'Доборная планка',door:doors[hinge],'corner-support':'Угловая опора',
    'corner-filler':'Угловая планка','corner-plinth':'Угловой цоколь','drawer-side':'Боковина ящика, '+hand,
    'drawer-front':'Передняя стенка ящика','drawer-back':'Задняя стенка ящика',
    'drawer-bottom':'Дно ящика','drawer-facade':'Фасад ящика'})[role] || 'Панель';
}
