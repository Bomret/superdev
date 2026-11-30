'use strict';

// release-version.js: the plain release number, `major.minor.patch` with 1-9 digits in each segment, the one version
// shape the SessionStart hooks accept from a plugin manifest.

const RELEASE = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})$/;

module.exports = { RELEASE };
