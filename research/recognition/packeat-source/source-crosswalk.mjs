/** A classification filename stem is never a segmentation/capture-group key.
 * Join only exact image bytes or an explicit source-provided, version-pinned crosswalk.
 * Explicit mappings still require retained evidence and consistent identities. */
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
export function linkSourceRecord(seg,records,mapping=null){
 if(!seg?.path||!digest(seg.sha256)||!Array.isArray(records))throw Error('invalid source observation');
 let found=records.filter(r=>digest(r.sha256)&&r.sha256===seg.sha256);
 let basis='exact-image-sha256';
 if(!found.length&&mapping){
  if(mapping.origin!=='publisher' || !digest(mapping.sourceSha256)||!mapping.version||!Array.isArray(mapping.entries))throw Error('unverified crosswalk');
  const join=mapping.entries.filter(x=>x.segmentationPath===seg.path&&x.segmentationSha256===seg.sha256);
  if(join.length!==1)return {verified:false,reason:'missing-or-ambiguous-publisher-entry'};
  found=records.filter(r=>r.path===join[0].classificationPath&&digest(r.sha256)&&r.sha256===join[0].classificationSha256);basis='explicit-publisher-crosswalk';
 }
 if(found.length!==1)return {verified:false,reason:found.length?'ambiguous-exact-image':'no-verified-link'};
 const r=found[0];if(typeof r.species!=='string'||!r.species||typeof r.captureGroup!=='string'||!r.captureGroup||r.captureGroupVerified!==true)return {verified:false,reason:'identity-or-capture-group-not-verified'};
 return {verified:true,basis,species:r.species,captureGroup:r.captureGroup};
}
