const sharedAssets = new WeakSet();

export function markSharedAsset(asset) {
  sharedAssets.add(asset);
}

export function disposeAssets(roots) {
  const assets = new Set();
  for (const root of roots) {
    root.traverse((child) => {
      if (child.geometry) assets.add(child.geometry);
      if (child.skeleton) assets.add(child.skeleton);
      for (const material of [child.material].flat()) {
        if (!material) continue;
        assets.add(material);
        for (const value of Object.values(material)) {
          if (value?.isTexture) assets.add(value);
        }
      }
    });
  }
  for (const asset of assets) {
    if (!sharedAssets.has(asset)) asset.dispose();
  }
}
