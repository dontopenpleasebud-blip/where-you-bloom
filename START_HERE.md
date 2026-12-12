# Where You Bloom | Clean production start
Target: 28 January 2027 (assumed upcoming birthday). This kit contains specifications and prompts, not an implemented application. Previous HTML experiments are references only.

1. Install Google Antigravity IDE, a supported Node.js LTS with npm, Git for Windows, and Chrome. Blender is optional later. Reopen your terminal after installing.
2. Verify `node -v`, `npm -v`, `git --version`. In Chrome open `chrome://gpu` and record WebGL 2 status and GPU renderer. Check Task Manager > Performance > GPU. Do not change drivers or OS security settings just to force a pass.
3. In a parent folder of your choice, run:
   ```powershell
   npm create vite@latest where-you-bloom -- --template react-ts
   cd where-you-bloom
   npm install
   npm run dev
   ```
   Confirm the Vite starter loads at the URL printed in the terminal. Stop with Ctrl+C. If PowerShell blocks npm.ps1, use Command Prompt or npm.cmd rather than weakening machine-wide execution policy.
4. Copy the contents of this kit into the new project root (next to package.json). Open that root in Antigravity. Do not use the old HTML as production code.
5. Run `git init` if not already a repository. Add `.local-assets/`, `.env*` (except a safe example), and `artifacts/private/` to the existing .gitignore before adding any test images. Verify with `git check-ignore .local-assets/test-photos/test-01.jpg`. Keep the repository local for now.
6. Keep 3–5 of your own test images in `.local-assets/test-photos/` (optional convenience folder). Use the future local file picker to select them. Do not import these files or put them in public/; a Git ignore rule alone does not protect files deployed by a bundler. Use nonsensitive samples, no EXIF/location data where practical. No recipient photographs in the project yet.
7. In Antigravity choose Software Engineering / planning mode if available. Paste prompts/00_PREFLIGHT.md into the agent. Review its plan and diagnostic report before running prompts/01_FOUNDATION.md. The agent must ask before remote actions, broad permissions, or destructive operations.
8. Later prompts are included for continuity, but only use them after the previous gate passes. The roadmap and PROGRESS.md record approval.
