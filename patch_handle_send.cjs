const fs = require('fs');
let content = fs.readFileSync('src/components/AIPanel.tsx', 'utf8');

const storeImport = `  const { 
    currentProvider, 
    selectedProvider, 
    messages, 
    addMessage,
    updateMessage,
    clearMessages,
    isAgentPlanning
  } = useAIAgentStore();`;

content = content.replace(/const \{\s*currentProvider,\s*selectedProvider,\s*messages,\s*addMessage,\s*clearMessages,\s*isAgentPlanning\s*\} = useAIAgentStore\(\);/, storeImport);

const handleSendNew = `
  const handleSend = async () => {
    if ((!input.trim() && !attachedFile) || isLoading) return;
    
    if (!currentProvider?.apiKey) {
      alert("Please configure your AI Provider API Key in Settings first.");
      setSettingsOpen(true);
      return;
    }

    let fullInput = input.trim();
    if (attachedFile) {
      fullInput += \`\\n\\n[Attached File: \${attachedFile.name}]\\n\${attachedFile.content}\`;
    }

    const userMessage = input.trim() || \`[Sent File: \${attachedFile?.name}]\`;
    
    setInput("");
    setAttachedFile(null);
    
    addMessage({ role: "user", content: userMessage });
    setIsLoading(true);

    try {
      const history = messages.map(m => ({ role: m.role === "user" ? "user" : "model", content: m.content }));
      
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: fullInput,
          tables,
          apiKey: currentProvider.apiKey,
          provider: currentProvider.id,
          baseUrl: currentProvider.baseUrl,
          messages: history
        })
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      
      const msgId = addMessage({ role: "assistant", content: "" });
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunkStr = decoder.decode(value, { stream: true });
        const lines = chunkStr.split("\\n\\n");
        
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.replace("data: ", "");
            try {
              const data = JSON.parse(dataStr);
              if (data.error) {
                addMessage({ role: "system", content: \`Error: \${data.error}\` });
                return;
              }
              if (data.text) {
                fullText += data.text;
                
                // Real-time update the message content
                // We'll strip the JSON block from the display if we can match it, or just display it as it arrives
                // A simple approach is just pushing it directly. 
                updateMessage(msgId, { content: fullText });
              }
            } catch (e) {
              // incomplete JSON chunk, wait for next
            }
          }
        }
      }

      // After streaming finishes, check if there's a JSON block with actions
      const actionMatch = fullText.match(/\\\`\\\`\\\`json\\s*(\\[[\\s\\S]*?\\])\\s*\\\`\\\`\\\`/);
      if (actionMatch) {
        try {
          const actions = JSON.parse(actionMatch[1]);
          // remove the JSON block from the visible text
          const cleanText = fullText.replace(/\\\`\\\`\\\`json\\s*\\[[\\s\\S]*?\\]\\s*\\\`\\\`\\\`/, '').trim();
          updateMessage(msgId, { content: cleanText, toolCalls: actions.length > 0 ? actions : undefined });
        } catch(e) {
          console.error("Failed to parse actions", e);
        }
      }

    } catch (err: any) {
      addMessage({ role: "system", content: \`Connection Error: \${err.message}\` });
    } finally {
      setIsLoading(false);
    }
  };
`;

content = content.replace(/const handleSend = async \(\) => \{[\s\S]*?\} catch \(err: any\) \{[\s\S]*?\} finally \{[\s\S]*?\}\s*\};\n/, handleSendNew);

fs.writeFileSync('src/components/AIPanel.tsx', content);
