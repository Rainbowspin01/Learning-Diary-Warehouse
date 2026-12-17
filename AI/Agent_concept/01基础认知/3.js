while (true) {
//准备上下文（压缩，组装）

    const response = await llm.chat(messages);
//是否继续往下执行 （是否有工具调用、流式传输是否中断、工具执行是否被中断、Hook是否阻止了后续执行、超出最大执行次数、上下文是否过长、压缩后是否过长）
    if (response.tool_calls.length === 0) {
      break;
   }

   for (const tool_call of response.tool_calls) { //工具的串行、并行执行
      const result = await executeTool(tool_call);
      messages.push(result);
   }

//做Memory、skills 预取

}