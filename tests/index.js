'use strict';
// Lets `node --test tests/` work on Node versions that resolve the folder
// as a module instead of searching it: load every *.test.js here.
const fs = require('fs');
const path = require('path');

fs.readdirSync(__dirname)
  .filter(f => f.endsWith('.test.js'))
  .sort()
  .forEach(f => require(path.join(__dirname, f)));
