const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');

const oldSystem = `        // Add system instruction as first message
        formattedMessages.unshift({ role: "system", content: systemInstruction });
        formattedMessages.push({ role: "user", content: prompt });`;

const newSystem = `        // Add system instruction
        if (provider === "nvidia") {
          if (formattedMessages.length > 0) {
            formattedMessages[0].content = systemInstruction + "\\n\\n" + formattedMessages[0].content;
          } else {
            prompt = systemInstruction + "\\n\\n" + prompt;
          }
        } else {
          formattedMessages.unshift({ role: "system", content: systemInstruction });
        }
        formattedMessages.push({ role: "user", content: prompt });`;

content = content.replace(oldSystem, newSystem);

fs.writeFileSync('server.ts', content);
