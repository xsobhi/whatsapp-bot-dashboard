const fs = require('fs');
let code = fs.readFileSync('public/script.js', 'utf8');

// Replace all instances of ` enius')` with `')`
code = code.replace(/ enius'\)/g, "')");

fs.writeFileSync('public/script.js', code);
console.log('Fixed script.js successfully without backslashes');
