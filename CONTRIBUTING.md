# Contributing

Teachers: the most useful thing you can send is an exam pattern we lack, or a question that came out badly. Open an issue and choose the matching form. Never paste an API key or an unused exam paper.

Developers:

1. `npm install`, then `npm run dev`.
2. Keep it easy for a teacher who is not technical: plain words, no jargon in messages.
3. Run `npm run check` before you open a pull request. Add a test when you change how AI replies are read, papers are checked, or Word files are made.

Rules the code keeps:

- API keys never reach the browser, and the app calls no service the teacher did not choose.
- AI writing only fills empty places. It never replaces what a teacher wrote without being asked.
- Papers are saved as readable JSON. A change to their shape must still open old files, so give new fields a default in `shared/types.ts`.
