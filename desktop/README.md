# SealSkin Desktop

Windows desktop shell for SealSkin, built with Electron.

## Commands

1. Install dependencies:
   `npm install`
2. Start the app:
   `npm run start`
3. Build Windows artifacts:
   `npm run make`

The desktop build stages the live `../browser_extension` assets into `./app/` before launch or packaging so the launcher continues to reuse the shared client UI.
