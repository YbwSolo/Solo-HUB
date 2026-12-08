# Der Koloss in Solo Hub

This folder is Der Koloss Community Edition by Vesper (MIT licence, see LICENSE and NOTICE.md), copied from its source with these changes:

- `assets/audio/beauty-of-annihilation.mp3` is left out. NOTICE.md says it belongs to Activision and is not covered by the licence, so the gramophone easter egg is silent here.
- `js/net.js`: PeerJS is told to use a secure connection, because the hub serves the game from its own address instead of https.
- `index.html`: the links to the website's About and Asset Archive pages are removed, as those pages are not part of this copy.
