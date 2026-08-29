import { access, readFile } from 'node:fs/promises';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

interface UnsafeTypeFinding {
	kind: 'explicit-any';
	file: string;
	line: number;
	column: number;
}

interface MissingDeclarationFinding {
	kind: 'missing-declaration';
	file: string;
	specifier: string;
}

type DeclarationFinding = UnsafeTypeFinding | MissingDeclarationFinding;

async function firstExisting(paths: readonly string[]): Promise<string | undefined> {
	for (const path of paths) {
		try {
			await access(path);
			return path;
		} catch {
			// Try the next declaration spelling.
		}
	}

	return undefined;
}

async function resolveDeclaration(
	fromFile: string,
	specifier: string
): Promise<string | undefined> {
	if (!specifier.startsWith('.')) return undefined;

	const rawPath = resolve(dirname(fromFile), specifier);
	const withoutJavaScriptExtension = ['.js', '.mjs', '.cjs'].includes(extname(rawPath))
		? rawPath.slice(0, -extname(rawPath).length)
		: rawPath;

	return firstExisting([
		`${rawPath}.d.ts`,
		`${withoutJavaScriptExtension}.d.ts`,
		`${rawPath}.svelte.d.ts`,
		`${withoutJavaScriptExtension}.svelte.d.ts`,
		resolve(rawPath, 'index.d.ts'),
		resolve(withoutJavaScriptExtension, 'index.d.ts')
	]);
}

function relativeSpecifiers(sourceFile: ts.SourceFile): string[] {
	const specifiers = new Set<string>();

	function visit(node: ts.Node): void {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			specifiers.add(node.moduleSpecifier.text);
		} else if (
			ts.isImportTypeNode(node) &&
			ts.isLiteralTypeNode(node.argument) &&
			ts.isStringLiteral(node.argument.literal)
		) {
			specifiers.add(node.argument.literal.text);
		}

		ts.forEachChild(node, visit);
	}

	visit(sourceFile);
	return [...specifiers].filter((specifier) => specifier.startsWith('.'));
}

async function publicDeclarationFindings(directory: string): Promise<DeclarationFinding[]> {
	const findings: DeclarationFinding[] = [];
	const pending = [resolve(directory, 'index.d.ts')];
	const visited = new Set<string>();

	while (pending.length > 0) {
		const file = pending.pop();
		if (!file || visited.has(file)) continue;
		const currentFile = file;
		visited.add(currentFile);

		const source = await readFile(currentFile, 'utf8');
		const sourceFile = ts.createSourceFile(currentFile, source, ts.ScriptTarget.Latest, true);

		function visit(node: ts.Node): void {
			if (node.kind === ts.SyntaxKind.AnyKeyword) {
				const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
				findings.push({
					kind: 'explicit-any',
					file: relative(directory, currentFile),
					line: position.line + 1,
					column: position.character + 1
				});
			}
			ts.forEachChild(node, visit);
		}

		visit(sourceFile);

		for (const specifier of relativeSpecifiers(sourceFile)) {
			const declaration = await resolveDeclaration(currentFile, specifier);
			if (declaration) {
				pending.push(declaration);
			} else {
				findings.push({
					kind: 'missing-declaration',
					file: relative(directory, currentFile),
					specifier
				});
			}
		}
	}

	return findings;
}

describe('[presence-025] humanspeak public declarations', () => {
	it('are complete and contain no explicit any keyword', async () => {
		const entry = fileURLToPath(import.meta.resolve('@humanspeak/svelte-motion'));
		const directory = process.env.PRESENCE_SUBJECT_DIST
			? resolve(process.env.PRESENCE_SUBJECT_DIST)
			: dirname(entry);
		const findings = await publicDeclarationFindings(directory);

		expect(findings).toEqual([]);
	});
});
