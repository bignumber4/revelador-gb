  // ---------------------------------------------------------------- exports
  const api = {
    buildPyramid, sGray, sRGB, boxBlur, hApply, hInv, hMul, hFit, hFromQuad, fitAffine,
    findSeeds, spectralPeaks, latticeCandidates, hFromBasis, lockLattice, blockTest, measureTile, sampleCells, fitFromConstraints, mapUV, warpUV, classify4, classifyGMM, detectLattice, cellUniformity, placeWindow, alignedEdges, sampleScreen, mapScreen, screenAffine, rotView, process, nudge, setOptions, rotateScreen, processWithCorners, classifyScreen, screenCorners,
    grayLevelFor, rgbLevelFor, matchAlbumFrame, albumTemplate, gridLines, lightEnvelope, tileConsensus, findWhole, readTones, toneStarts, placeWhole, windowScores, gridAgreement, fitCells, combFollow, combLock, placeByRim, placeLit, pixelPatch, rimSides, rimLight, glareFree, findScreenQuad,
    tune: (o) => Object.assign(TUNE, o || {}),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GBX = api;
})(typeof self !== 'undefined' ? self : this);

