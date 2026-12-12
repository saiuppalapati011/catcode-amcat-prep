# CatCode — AMCAT & SHL Automata Prep Platform

A retro cat-themed, LeetCode-style coding preparation platform built specifically for the **AMCAT / SHL Computer Programming & Automata** exam. Zero external npm dependencies — runs 100% locally on **Windows, macOS, and Linux**.

## Features
- **Beginner Mode (*Kitten Trail*)**: 150 progressive coding problems across 11 stages (Basics & I/O → Conditionals → Loops → Patterns → 1D/2D Arrays → Strings → Sliding Window & Logic → File Handling → Enums → Structs).
- **Advanced Mode (*Boss Cat*)**: 25 exact AMCAT / SHL Automata coding & Automata Fix debugging problems with visible + hidden test cases and exam explanations.
- **50 Timed AMCAT MCQs**: Official syllabus-mapped multiple-choice questions with 60-second timer and instant explanations.
- **VS Code-Style IDE (Monaco Editor)**: Syntax highlighting, auto-closing brackets/quotes, autocomplete snippets, Fullscreen mode, and local execution in **C, C++, Java, and Python**.
- **Progress Tracking**: Streaks, solved counts, syllabus mastery bars, and submission history saved in browser `localStorage`.

---

## Quick Start (Zero `npm install` Needed!)

### 1. Prerequisite (Required)
- **Node.js** (v18 or newer): Download from [nodejs.org](https://nodejs.org/).

### 2. Optional Language Compilers (for running code locally)
Install the languages you want to code in:
- **Python 3**: [python.org](https://www.python.org/downloads/) *(On Windows, check **"Add Python to PATH"** during install)*
- **C / C++ (`gcc` / `g++`)**:
  - **macOS**: Run `xcode-select --install` in Terminal
  - **Windows**: Install MinGW/MSYS2 or [WinLibs](https://winlibs.com/) and add `bin` to `PATH`
  - **Linux**: `sudo apt install build-essential`
- **Java (`javac` / `java`)**:
  - **macOS**: `brew install openjdk`
  - **Windows**: `winget install EclipseAdoptium.Temurin.17.JDK` (or download from [adoptium.net](https://adoptium.net/))

---

## How to Run

### Option A: One-Click / Script Launch
- **Windows**: Double-click `start-windows.bat`
- **macOS / Linux**:
  ```bash
  chmod +x start-mac-linux.sh
  ./start-mac-linux.sh
  ```

### Option B: Manual Terminal Launch (Any OS)
```bash
git clone https://github.com/saiuppalapati011/catcode-amcat-prep.git
cd catcode-amcat-prep
node server.js
```
Then open **http://localhost:3456** in your browser.

*(To use a different port, run `PORT=8080 node server.js` on Mac/Linux or `set PORT=8080 && node server.js` on Windows.)*

---

## Deploy Online for Free (Render)
1. Sign in to [render.com](https://render.com) with GitHub.
2. Click **New + → Blueprint** (or **Web Service**), select `saiuppalapati011/catcode-amcat-prep`.
3. Render automatically detects `render.yaml` and `Dockerfile` (with Node.js + GCC, G++, Java, and Python 3) on the **Free** plan.
4. Click **Apply / Deploy** — your live `https://...onrender.com` URL will be ready in ~2 minutes!
