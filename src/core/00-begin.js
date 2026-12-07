/* GBX core: automatic Game Boy screen detection + 4-tone pixel reconstruction.
 * Pure JS, no dependencies. Works in browsers and Node.
 * Part of Revelador GB. Copyright (C) 2026 bignumber4. SPDX-License-Identifier: GPL-3.0-or-later
 * Coordinates: image (x,y) in full-resolution pixels (pixel centers at integers);
 * lattice (u,v) in Game Boy pixels (cell i spans [i, i+1)).
 */
(function (root) {
  'use strict';

