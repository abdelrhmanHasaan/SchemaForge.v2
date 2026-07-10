const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldStr = `        let model = "gpt-4o";
        if (provider === "openrouter") model = "anthropic/claude-3.5-sonnet";
        if (provider === "nvidia") model = "meta/llama-3.3-70b-instruct";`;

const newStr = `        let useModel = model;
        if (!useModel) {
          useModel = "gpt-4o";
          if (provider === "openrouter") useModel = "anthropic/claude-3.5-sonnet";
          if (provider === "nvidia") useModel = "meta/llama-3.3-70b-instruct";
        }`;

// Replace globally or specifically this one remaining occurrence
content = content.replace(oldStr, newStr);

fs.writeFileSync('server.ts', content);
