# repAIr diagnosis checklist

- [x] Add home page links for database search and photo identification. Verified the photo shortcut through upload and AI identification.
- [x] Research the confirmed item and a general troubleshooting topic. Compare manufacturer documentation and independent repair sources where available. The source section shows links and marks agreement only when at least three distinct publisher domains are cited for the same finding.
- [x] Show disagreements, limited evidence, and unavailable research. A plan still labels uncertainty and includes a verification step. Tested citation grouping and checked real MindDo responses.
- [x] Add My Items as an entry point. Confirm the saved item and use its item type, model, and up to three linked repair records. Verified that a completed repair can be found and used in the next diagnosis for the same saved item.
- [x] Add a repair preferences form for spending limit and currency, experience, tools, time, and repair approach. Account preferences use Supabase user metadata. Guest preferences stay in the browser. The browser test verified persistence across reload.
- [x] Give people control of personal context. The diagnosis form can omit preferences and linked outcomes. Only the confirmed item type, model, and a general topic are sent to the separate web search. Tested that search excludes budget, tool notes, private symptoms, and past outcomes.
- [x] Save what worked. The completed repair and optional outcome note are linked to the exact saved item. Repair plans and outcomes stay on the device.
- [x] Verify regressions with `node --experimental-vm-modules --test` and exercise the local browser against the real MindDo service.

Production release is separate from the local implementation and verification.
