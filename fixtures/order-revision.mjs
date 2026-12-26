import {issueOrderRevision} from '../scripts/order-revision.mjs';
export const pin=(c,bytes=32)=>({bytes,sha256:c.repeat(64)});
export function revisionFixture(patch={}) {
  const current={orderId:'order-44',revisionId:'R3',parentRevisionId:'R2',codeRevision:'a'.repeat(40),
    measurements:{height:810,widths:[600,604]},openQuestions:[],
    intent:{measured:{depth:400},options:{materialName:'example',frontFacing:'+Z'}},
    catalog:{version:'2026.1',...pin('0')},shopProfile:{version:'shop.1',...pin('1')},
    recipe:pin('2'),receipt:pin('3'),b3d:pin('4'),xml:pin('5'),album:pin('6'),...patch};
  return {current,passport:issueOrderRevision(current,'measured-'+'1'.repeat(32))};
}
