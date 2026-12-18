/** Attach the authored local transforms to their existing animated railway nodes. */
export function installLocomotiveDetails(train, detail) {
  if (train.userData.hasNo7Fittings) return;
  const pairs=[];
  detail.traverse(frame => {
    if (!frame.userData.locoRigTarget) return;
    const target=train.getObjectByName(frame.userData.locoRigTarget);
    if (!target) throw new Error('Missing locomotive rig node '+frame.userData.locoRigTarget);
    pairs.push([frame,target]);
  });
  if (pairs.length!==9) throw new Error('Incomplete No 7 locomotive detail asset');
  for (const [frame,target] of pairs) {
    for (const part of [...frame.children]) {
      if (!part.userData.locoRigTarget) target.add(part);
    }
  }
  train.userData.hasNo7Fittings=true;
}
