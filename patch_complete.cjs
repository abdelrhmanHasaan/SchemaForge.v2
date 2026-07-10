const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const catchFinallyOld = `    } catch (err: any) {
      addMessage({ role: "system", content: \`Connection Error: \${err.message}\` });
    } finally {
      if (aiStatus !== "idle") { setAiStatus("idle"); }
      
    }`;

const catchFinallyNew = `      setAiStatus("complete");
      setTimeout(() => setAiStatus("idle"), 2000);
    } catch (err: any) {
      addMessage({ role: "system", content: \`Connection Error: \${err.message}\` });
      setAiStatus("idle");
    } finally {
      // Nothing here
    }`;

content = content.replace(catchFinallyOld, catchFinallyNew);

fs.writeFileSync('src/components/AIPanel.tsx', content);
