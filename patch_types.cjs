const fs = require('fs');
let content = fs.readFileSync('src/components/TypeSelector.tsx', 'utf8');

const oldGroups = `  {
    label: "Binary",
    options: ["bytea"]
  },`;

const newGroups = `  {
    label: "Binary & Bit",
    options: ["bytea", "bit", "bit varying"]
  },
  {
    label: "Ranges",
    options: ["int4range", "int8range", "numrange", "tsrange", "tstzrange", "daterange"]
  },
  {
    label: "Object IDs",
    options: ["oid"]
  },
  {
    label: "Custom",
    options: ["enum", "composite", "domain"]
  },`;

content = content.replace(oldGroups, newGroups);
fs.writeFileSync('src/components/TypeSelector.tsx', content);
