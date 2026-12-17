const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const PORT = process.env.PORT || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const QUESTIONS_FILE = path.join(PUBLIC_DIR, 'data', 'questions.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const IS_WIN = process.platform === 'win32';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function commandWorks(cmd, args = ['--version']) {
  try {
    const res = spawnSync(cmd, args, { encoding: 'utf8', timeout: 3000 });
    return res.status === 0;
  } catch {
    return false;
  }
}

function resolveTool(candidates, versionArgs = ['--version']) {
  for (const cand of candidates) {
    if (!cand) continue;
    if (path.isAbsolute(cand) && !fs.existsSync(cand)) continue;
    if (commandWorks(cand, versionArgs)) return cand;
  }
  return null;
}

const javaHome = process.env.JAVA_HOME;
const exe = IS_WIN ? '.exe' : '';

const TOOLS = {
  gcc: resolveTool(['gcc', '/usr/bin/gcc', '/opt/homebrew/bin/gcc']),
  gpp: resolveTool(['g++', '/usr/bin/g++', '/opt/homebrew/bin/g++']),
  javac: resolveTool([
    javaHome ? path.join(javaHome, 'bin', 'javac' + exe) : null,
    '/opt/homebrew/opt/openjdk/bin/javac',
    '/opt/homebrew/opt/openjdk@23/bin/javac',
    'javac',
  ], ['-version']),
  java: resolveTool([
    javaHome ? path.join(javaHome, 'bin', 'java' + exe) : null,
    '/opt/homebrew/opt/openjdk/bin/java',
    '/opt/homebrew/opt/openjdk@23/bin/java',
    'java',
  ], ['-version']),
  python: resolveTool([
    '/opt/homebrew/bin/python3',
    '/usr/bin/python3',
    'python3',
    'python',
  ]),
};

function normalizeOutput(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

function missingToolError(name, installHint) {
  return {
    status: 'COMPILE_ERROR',
    compileError: `${name} was not found on this machine.\n${installHint}`,
    results: [],
  };
}

function formatCompileError(comp) {
  const parts = [];
  if (comp.error) parts.push(`[Process Error: ${comp.error.code || comp.error.message}]`);
  if (comp.stderr && comp.stderr.trim()) parts.push(comp.stderr.trim());
  if (comp.stdout && comp.stdout.trim()) parts.push(comp.stdout.trim());
  return parts.join('\n') || `Compiler exited with status ${comp.status}`;
}

function wrapWithDriver(language, code, driverCode) {
  if (!driverCode || !driverCode.includes('{{USER_CODE}}')) return code;
  if (language === 'c' || language === 'cpp') {
    if (/\bint\s+main\s*\(/.test(code)) return code;
  } else if (language === 'java') {
    if (/public\s+static\s+void\s+main\s*\(/.test(code)) return code;
  } else if (language === 'python') {
    if (/if\s+__name__\s*==\s*['"]__main__['"]/.test(code)) return code;
  }
  return driverCode.replace('{{USER_CODE}}', code);
}

function loadQuestionMap() {
  try {
    if (fs.existsSync(QUESTIONS_FILE)) {
      const list = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8'));
      const map = new Map();
      for (const q of list) map.set(q.id, q);
      return map;
    }
  } catch (err) {
    console.error('Failed to load questions.json:', err.message);
  }
  return new Map();
}

const QUESTION_MAP = loadQuestionMap();

function executeCode({ questionId, isSubmit, language, code, driverCode, testCases, customInput }) {
  const q = questionId ? QUESTION_MAP.get(questionId) : null;
  const resolvedDriver = driverCode ?? (q && q.driverCode ? q.driverCode[language] : null);
  const resolvedCases = testCases ?? (q && Array.isArray(q.testCases)
    ? (isSubmit ? q.testCases : q.testCases.filter((t) => !t.hidden))
    : []);
  const finalCode = wrapWithDriver(language, code || '', resolvedDriver);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'catcode-'));
  const caseTimeoutMs = language === 'java' ? 8000 : 6000;
  try {
    let runCmd = '';
    let runArgs = [];

    if (language === 'c') {
      if (!TOOLS.gcc) {
        return missingToolError('GCC (gcc)', 'Install MinGW/MSYS2 on Windows, Xcode CLT on Mac, or build-essential on Linux.');
      }
      const src = path.join(tmpDir, 'main.c');
      const bin = path.join(tmpDir, IS_WIN ? 'main.exe' : 'main');
      fs.writeFileSync(src, finalCode, 'utf8');
      const comp = spawnSync(TOOLS.gcc, [src, '-O1', '-lm', '-o', bin], {
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 25000,
      });
      if (comp.status !== 0) {
        return {
          status: 'COMPILE_ERROR',
          compileError: formatCompileError(comp),
          results: [],
        };
      }
      runCmd = bin;
    } else if (language === 'cpp') {
      if (!TOOLS.gpp) {
        return missingToolError('G++ (g++)', 'Install MinGW/MSYS2 on Windows, Xcode CLT on Mac, or build-essential on Linux.');
      }
      const src = path.join(tmpDir, 'main.cpp');
      const bin = path.join(tmpDir, IS_WIN ? 'main.exe' : 'main');
      fs.writeFileSync(src, finalCode, 'utf8');
      const comp = spawnSync(TOOLS.gpp, ['-std=c++17', src, '-O1', '-o', bin], {
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 25000,
      });
      if (comp.status !== 0) {
        return {
          status: 'COMPILE_ERROR',
          compileError: formatCompileError(comp),
          results: [],
        };
      }
      runCmd = bin;
    } else if (language === 'java') {
      if (!TOOLS.javac || !TOOLS.java) {
        return missingToolError('Java JDK (javac/java)', 'Install OpenJDK (e.g., brew install openjdk on Mac or winget install EclipseAdoptium.Temurin.17.JDK on Windows).');
      }
      const classMatch = finalCode.match(/public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
      const className = classMatch ? classMatch[1] : 'Main';
      const src = path.join(tmpDir, `${className}.java`);
      fs.writeFileSync(src, finalCode, 'utf8');
      const comp = spawnSync(TOOLS.javac, ['-J-Xmx128m', src], {
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 25000,
      });
      if (comp.status !== 0) {
        return {
          status: 'COMPILE_ERROR',
          compileError: formatCompileError(comp),
          results: [],
        };
      }
      runCmd = TOOLS.java;
      runArgs = ['-Xmx64m', '-cp', tmpDir, className];
    } else if (language === 'python') {
      if (!TOOLS.python) {
        return missingToolError('Python 3', 'Install Python 3 from python.org (make sure to check "Add Python to PATH" on Windows).');
      }
      const src = path.join(tmpDir, 'main.py');
      fs.writeFileSync(src, finalCode, 'utf8');
      runCmd = TOOLS.python;
      runArgs = [src];
    } else {
      return {
        status: 'RUNTIME_ERROR',
        compileError: `Unsupported language: ${language}`,
        results: [],
      };
    }

    const casesToRun =
      typeof customInput === 'string'
        ? [{ input: customInput, expected: null, isCustom: true, hidden: false }]
        : resolvedCases.map((tc) => ({
            input: tc.input ?? '',
            expected: tc.output ?? '',
            hidden: Boolean(tc.hidden),
            explanation: tc.explanation || '',
          }));

    const results = [];
    let allPassed = true;
    let firstFailureStatus = null;

    for (let i = 0; i < casesToRun.length; i++) {
      const tc = casesToRun[i];
      const caseDir = path.join(tmpDir, `case_${i}`);
      fs.mkdirSync(caseDir, { recursive: true });
      const start = process.hrtime.bigint();
      const proc = spawnSync(runCmd, runArgs, {
        cwd: caseDir,
        input: tc.input,
        encoding: 'utf8',
        timeout: caseTimeoutMs,
        maxBuffer: 1024 * 1024,
      });
      const elapsedMs = Math.max(
        1,
        Math.round(Number(process.hrtime.bigint() - start) / 1e6)
      );

      if (proc.error && proc.error.code === 'ETIMEDOUT') {
        allPassed = false;
        firstFailureStatus = firstFailureStatus || 'TIME_LIMIT_EXCEEDED';
        results.push({
          caseNumber: i + 1,
          hidden: tc.hidden,
          isCustom: Boolean(tc.isCustom),
          status: 'TIME_LIMIT_EXCEEDED',
          passed: false,
          runtimeMs: elapsedMs,
          input: tc.hidden ? '[Hidden]' : tc.input,
          expected: tc.hidden ? '[Hidden]' : tc.expected,
          actual: '',
          stderr: `Execution timed out (> ${caseTimeoutMs} ms)`,
        });
        continue;
      }

      if (proc.status !== 0) {
        allPassed = false;
        firstFailureStatus = firstFailureStatus || 'RUNTIME_ERROR';
        results.push({
          caseNumber: i + 1,
          hidden: tc.hidden,
          isCustom: Boolean(tc.isCustom),
          status: 'RUNTIME_ERROR',
          passed: false,
          runtimeMs: elapsedMs,
          input: tc.hidden ? '[Hidden]' : tc.input,
          expected: tc.hidden ? '[Hidden]' : tc.expected,
          actual: proc.stdout || '',
          stderr: proc.stderr || `Process exited with code ${proc.status}`,
        });
        continue;
      }

      const actualNorm = normalizeOutput(proc.stdout);
      const expectedNorm = tc.expected !== null ? normalizeOutput(tc.expected) : null;
      const passed = tc.isCustom ? true : actualNorm === expectedNorm;

      if (!passed) {
        allPassed = false;
        firstFailureStatus = firstFailureStatus || 'WRONG_ANSWER';
      }

      results.push({
        caseNumber: i + 1,
        hidden: tc.hidden,
        isCustom: Boolean(tc.isCustom),
        status: tc.isCustom ? 'CUSTOM_RUN' : passed ? 'PASSED' : 'WRONG_ANSWER',
        passed,
        runtimeMs: elapsedMs,
        input: tc.hidden ? '[Hidden]' : tc.input,
        expected: tc.hidden ? '[Hidden]' : tc.expected,
        actual: tc.hidden && !passed ? '[Hidden]' : proc.stdout,
        stderr: proc.stderr || '',
      });
    }

    const overallStatus =
      typeof customInput === 'string'
        ? firstFailureStatus || 'CUSTOM_RUN'
        : allPassed
        ? 'ACCEPTED'
        : firstFailureStatus || 'WRONG_ANSWER';

    return {
      status: overallStatus,
      results,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function readJsonFile(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  return fallback;
}

function writeJsonFile(file, data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

function getSessionUser(req) {
  const token = parseCookies(req).catcode_session;
  if (!token) return null;
  const sessions = readJsonFile(SESSIONS_FILE, {});
  const username = sessions[token];
  if (!username) return null;
  const users = readJsonFile(USERS_FILE, {});
  if (!users[username]) return null;
  return { token, username, user: users[username] };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 4 * 1024 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (e) {
        reject(e);
      }
    });
  });
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/health') {
    sendJson(res, 200, {
      platform: process.platform,
      tools: {
        c: Boolean(TOOLS.gcc),
        cpp: Boolean(TOOLS.gpp),
        java: Boolean(TOOLS.javac && TOOLS.java),
        python: Boolean(TOOLS.python),
      },
    });
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/auth/me') {
    const sess = getSessionUser(req);
    if (!sess) {
      sendJson(res, 200, { authenticated: false });
      return;
    }
    sendJson(res, 200, {
      authenticated: true,
      username: sess.username,
      progress: sess.user.progress,
    });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/register') {
    try {
      const { username, password } = await readJsonBody(req);
      const cleanUser = String(username || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
        sendJson(res, 400, { error: 'Username must be 3-24 characters (letters, numbers, underscore).' });
        return;
      }
      if (String(password || '').length < 4) {
        sendJson(res, 400, { error: 'Password must be at least 4 characters.' });
        return;
      }
      const users = readJsonFile(USERS_FILE, {});
      if (users[cleanUser]) {
        sendJson(res, 409, { error: 'Username already exists. Please sign in instead.' });
        return;
      }
      const initialProgress = {
        solvedIds: [],
        solvedMcqs: [],
        submissions: {},
        streakDays: 1,
        lastActiveDate: new Date().toISOString().slice(0, 10),
        mode: 'beginner',
      };
      users[cleanUser] = {
        passwordHash: hashPassword(String(password)),
        createdAt: new Date().toISOString(),
        progress: initialProgress,
      };
      writeJsonFile(USERS_FILE, users);

      const token = crypto.randomBytes(32).toString('hex');
      const sessions = readJsonFile(SESSIONS_FILE, {});
      sessions[token] = cleanUser;
      writeJsonFile(SESSIONS_FILE, sessions);

      sendJson(
        res,
        201,
        { authenticated: true, username: cleanUser, progress: initialProgress },
        { 'Set-Cookie': `catcode_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000` }
      );
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/login') {
    try {
      const { username, password } = await readJsonBody(req);
      const cleanUser = String(username || '').trim().toLowerCase();
      const users = readJsonFile(USERS_FILE, {});
      const user = users[cleanUser];
      if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
        sendJson(res, 401, { error: 'Invalid username or password.' });
        return;
      }
      const token = crypto.randomBytes(32).toString('hex');
      const sessions = readJsonFile(SESSIONS_FILE, {});
      sessions[token] = cleanUser;
      writeJsonFile(SESSIONS_FILE, sessions);

      sendJson(
        res,
        200,
        { authenticated: true, username: cleanUser, progress: user.progress },
        { 'Set-Cookie': `catcode_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000` }
      );
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/auth/logout') {
    const token = parseCookies(req).catcode_session;
    if (token) {
      const sessions = readJsonFile(SESSIONS_FILE, {});
      delete sessions[token];
      writeJsonFile(SESSIONS_FILE, sessions);
    }
    sendJson(
      res,
      200,
      { authenticated: false },
      { 'Set-Cookie': 'catcode_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' }
    );
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/progress') {
    const sess = getSessionUser(req);
    if (!sess) {
      sendJson(res, 401, { error: 'Not authenticated' });
      return;
    }
    try {
      const progress = await readJsonBody(req);
      const users = readJsonFile(USERS_FILE, {});
      users[sess.username].progress = progress;
      writeJsonFile(USERS_FILE, users);
      sendJson(res, 200, { saved: true });
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/execute') {
    try {
      const payload = await readJsonBody(req);
      const result = executeCode(payload);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { status: 'ERROR', compileError: err.message, results: [] });
    }
    return;
  }

  let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`\n🐱 CatCode server running at http://localhost:${PORT}`);
  console.log(`   Platform : ${process.platform}`);
  console.log(`   C (gcc)  : ${TOOLS.gcc ? 'Ready' : 'Not found'}`);
  console.log(`   C++ (g++): ${TOOLS.gpp ? 'Ready' : 'Not found'}`);
  console.log(`   Java     : ${TOOLS.javac && TOOLS.java ? 'Ready' : 'Not found'}`);
  console.log(`   Python 3 : ${TOOLS.python ? 'Ready' : 'Not found'}\n`);
});
