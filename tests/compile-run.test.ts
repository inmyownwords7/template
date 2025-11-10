import { describe, it, expect } from "vitest";
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

// ---- helper: forbid Node-only modules in student source
function assertNoForbiddenImports(code: string, file: string) {
    const forbidden = /\b(from\s+['"](?:fs|path|os|child_process|node:.*)['"]|require\(['"](fs|path|os|child_process|node:.*)['"]\))/g;
    if (forbidden.test(code)) {
        throw new Error(`Forbidden Node import in ${file}. Apps Script doesn't support Node modules.`);
    }
}

// ---- helper: transpile TS like a GAS-safe build (ES2019 + CJS)
function transpile(filePath: string, code: string) {
    const out = ts.transpileModule(code, {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2019,
            lib: ["es2019"]
        },
        fileName: filePath,
        reportDiagnostics: true,
    });
    if (out.diagnostics?.length) {
        const msg = ts.formatDiagnosticsWithColorAndContext(out.diagnostics, {
            getCanonicalFileName: f => f,
            getCurrentDirectory: () => process.cwd(),
            getNewLine: () => "\n",
        });
        throw new Error(`TypeScript errors in ${filePath}:\n${msg}`);
    }
    return out.outputText;
}

// ---- helper: execute combined JS in a clean global
function runInSandbox(code: string) {
    const context: any = {
        console,
        globalThis: {},
        // Simulate minimal Apps Script globals if needed later
        // SpreadsheetApp: {},
    };
    vm.createContext(context);
    vm.runInContext(code, context, { timeout: 1000, displayErrors: true });
    return context;
}

describe("GAS-compat mock: solution.ts -> solution.js can run in GAS", () => {
    it("transpiles student code to ES2019 CJS and exposes global function", () => {
        const appPath = path.join(process.cwd(), "src/app.ts");
        const solPath = path.join(process.cwd(), "src/solution.ts");

        const appSrc = fs.readFileSync(appPath, "utf8");
        const solSrc = fs.readFileSync(solPath, "utf8");

        // forbid Node-only imports
        assertNoForbiddenImports(appSrc, "src/app.ts");
        assertNoForbiddenImports(solSrc, "src/solution.ts");

        // transpile both files (simulate build)
        const jsSolution = transpile("src/solution.ts", solSrc);
        const jsApp      = transpile("src/app.ts", appSrc);

        // load in order: solution first, then app that assigns to global
        const bundle = `${jsSolution}\n${jsApp}`;

        const ctx = runInSandbox(bundle);

        // the GAS global should now exist
        expect(typeof ctx.globalThis.headersFromApi).toBe("function");

        // basic behavioral smoke test (you can replace with your real cases)
        const headers = ctx.globalThis.headersFromApi({ id: 1, user: { name: "Alice" } });
        expect(Array.isArray(headers)).toBe(true);
    });
});