const fs = require('fs');
let code = fs.readFileSync('public/script.js', 'utf8');

// The syntax error is things like: $(\'id enius')
// We want to convert it to: $('id')
code = code.replace(/\$\(\\'([^']+?)(?:\s+enius)?'\)/g, "$('$1')");

fs.writeFileSync('public/script.js', code);
console.log('Fixed script.js successfully');
