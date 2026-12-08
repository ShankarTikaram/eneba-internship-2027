# Export the original Codex conversation

This session's thread ID is `01a253e8-9c6f-7d83-aacf-58086b05330d`. After the final response appears, run from the project root.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File docs/export-transcript.ps1 -ThreadId 01a253e8-9c6f-7d83-aacf-58086b05330d
```

The exporter reads the saved Codex session JSONL and writes the original user and assistant messages to `docs/AI-Conversation.md`. It preserves message order and text, including progress updates and messages shown through the question interface. The raw session stays in the Codex session directory and contains execution metadata. If your session is stored elsewhere, pass its exact path with `-SessionFile`. If work continues in a different Codex thread, save the first export separately before exporting the next thread and submit all conversation records.

The assignment requires the full AI conversation, including prompts and responses, in Markdown or as a conversation link. For this Codex workflow, attach the generated Markdown to the reply to the registration email alongside the GitHub link and verified Render URL. Check that the file begins with the original project prompt, includes the deployment and submission audit, and ends with the latest assistant response. The generated conversation and raw session files are ignored by Git.
