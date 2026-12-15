import { readFileSync } from "node:fs";

const BS = String.fromCharCode(92);
const BT = String.fromCharCode(96);
const NL = String.fromCharCode(10);
const TAB = String.fromCharCode(9);
const VOID_TAGS = new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"param",
	"source",
	"track",
	"wbr",
]);
let runtimeSpecifier = "@gjuoun/safe-ui/jsx-runtime";
function importLine() {
	return "import { __jsxTpl } from " + JSON.stringify(runtimeSpecifier) + ";" + NL;
}

function isIdentStart(c) {
	return (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_" || c === "$";
}
function isIdentChar(c) {
	return isIdentStart(c) || (c >= "0" && c <= "9");
}

function skipString(s, i) {
	const q = s[i];
	i++;
	while (i < s.length) {
		const c = s[i];
		if (c === BS) {
			i += 2;
			continue;
		}
		if (c === q) return i + 1;
		i++;
	}
	return i;
}
function skipTemplate(s, i) {
	i++;
	while (i < s.length) {
		const c = s[i];
		if (c === BS) {
			i += 2;
			continue;
		}
		if (c === BT) return i + 1;
		if (c === "$" && s[i + 1] === "{") {
			i = skipBalanced(s, i + 1);
			continue;
		}
		i++;
	}
	return i;
}
function skipComment(s, i) {
	if (s[i + 1] === "/") {
		const j = s.indexOf(NL, i);
		return j === -1 ? s.length : j;
	}
	const j = s.indexOf("*/", i + 2);
	return j === -1 ? s.length : j + 2;
}
function skipBalanced(s, i) {
	const pairs = { "(": ")", "{": "}", "[": "]" };
	const open = s[i];
	const close = pairs[open];
	let depth = 0;
	while (i < s.length) {
		const c = s[i];
		if (c === "'" || c === '"') {
			i = skipString(s, i);
			continue;
		}
		if (c === BT) {
			i = skipTemplate(s, i);
			continue;
		}
		if (c === "/" && (s[i + 1] === "/" || s[i + 1] === "*")) {
			i = skipComment(s, i);
			continue;
		}
		if (c === open) depth++;
		else if (c === close) {
			depth--;
			if (depth === 0) return i + 1;
		}
		i++;
	}
	return i;
}
function splitTopLevel(s) {
	const parts = [];
	let depth = 0;
	let start = 0;
	let i = 0;
	while (i < s.length) {
		const c = s[i];
		if (c === "'" || c === '"') {
			i = skipString(s, i);
			continue;
		}
		if (c === BT) {
			i = skipTemplate(s, i);
			continue;
		}
		if (c === "/" && (s[i + 1] === "/" || s[i + 1] === "*")) {
			i = skipComment(s, i);
			continue;
		}
		if (c === "(" || c === "{" || c === "[") depth++;
		else if (c === ")" || c === "}" || c === "]") depth--;
		else if (c === "," && depth === 0) {
			parts.push(s.slice(start, i));
			start = i + 1;
		}
		i++;
	}
	parts.push(s.slice(start));
	return parts;
}
function findTopLevelChar(s, target) {
	let depth = 0;
	let i = 0;
	while (i < s.length) {
		const c = s[i];
		if (c === "'" || c === '"') {
			i = skipString(s, i);
			continue;
		}
		if (c === BT) {
			i = skipTemplate(s, i);
			continue;
		}
		if (c === "/" && (s[i + 1] === "/" || s[i + 1] === "*")) {
			i = skipComment(s, i);
			continue;
		}
		if (c === "(" || c === "{" || c === "[") depth++;
		else if (c === ")" || c === "}" || c === "]") depth--;
		else if (c === target && depth === 0) return i;
		i++;
	}
	return -1;
}
function parseStringLiteral(expr) {
	const t = expr.trim();
	const q = t[0];
	if (q !== "'" && q !== '"') return null;
	const end = skipString(t, 0);
	if (t.slice(end).trim() !== "") return null;
	const body = t.slice(1, end - 1);
	let out = "";
	for (let i = 0; i < body.length; i++) {
		const c = body[i];
		if (c === BS && i + 1 < body.length) {
			const n = body[i + 1];
			if (n === "n") out += NL;
			else if (n === "t") out += TAB;
			else if (n === "r") out += String.fromCharCode(13);
			else out += n;
			i++;
		} else out += c;
	}
	return out;
}
function isNumberLiteral(t) {
	return /^-?[0-9]+(\.[0-9]+)?$/.test(t);
}
function escapeAttrTpl(v) {
	return v.split("&").join("&amp;").split('"').join("&quot;");
}
function parseTpl(tagExpr, propsExpr) {
	const tag = parseStringLiteral(tagExpr);
	if (tag === null || tag === "") return null;
	const props = propsExpr.trim();
	if (props[0] !== "{") return null;
	if (skipBalanced(props, 0) !== props.length) return null;
	const inner = props.slice(1, -1);
	const members = inner.trim() === "" ? [] : splitTopLevel(inner);
	const attrs = [];
	let attrHtml = "";
	let childrenExpr = null;
	for (const rawMember of members) {
		const member = rawMember.trim();
		if (member === "") continue;
		if (member.startsWith("...")) return null;
		const colon = findTopLevelChar(member, ":");
		let key = "";
		let valueExpr = "";
		if (colon === -1) {
			key = member;
			valueExpr = member;
			if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) return null;
		} else {
			const keyRaw = member.slice(0, colon).trim();
			valueExpr = member.slice(colon + 1).trim();
			const keyLit = parseStringLiteral(keyRaw);
			key = keyLit !== null ? keyLit : keyRaw;
			if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) return null;
		}
		if (key === "children") {
			childrenExpr = valueExpr;
			continue;
		}
		if (colon === -1) return null;
		const lit = parseStringLiteral(valueExpr);
		if (lit !== null) {
			attrs.push([key, lit]);
			attrHtml +=
				" " + key + "=" + String.fromCharCode(34) + escapeAttrTpl(lit) + String.fromCharCode(34);
			continue;
		}
		if (isNumberLiteral(valueExpr)) {
			attrs.push([key, valueExpr]);
			attrHtml += " " + key + "=" + String.fromCharCode(34) + valueExpr + String.fromCharCode(34);
			continue;
		}
		if (valueExpr === "true") {
			attrs.push([key, ""]);
			attrHtml += " " + key;
			continue;
		}
		if (valueExpr === "false" || valueExpr === "null" || valueExpr === "undefined") continue;
		return null;
	}
	let items = [];
	if (childrenExpr !== null) {
		const c = childrenExpr.trim();
		if (c[0] === "[" && skipBalanced(c, 0) === c.length) {
			const body = c.slice(1, -1);
			items = body.trim() === "" ? [] : splitTopLevel(body);
		} else items = [c];
	}
	const texts = [""];
	const holes = [];
	for (const rawItem of items) {
		const item = rawItem.trim();
		if (item === "") continue;
		const lit = parseStringLiteral(item);
		if (lit !== null) {
			texts[texts.length - 1] += lit;
			continue;
		}
		if (isNumberLiteral(item)) {
			texts[texts.length - 1] += item;
			continue;
		}
		const sub = parseTplFromCall(item);
		if (sub !== null) {
			texts[texts.length - 1] += sub.openHtml + (sub.texts[0] ?? "");
			for (let q = 0; q < sub.holes.length; q++) {
				holes.push(sub.holes[q]);
				texts.push(sub.texts[q + 1] ?? "");
			}
			texts[texts.length - 1] += sub.closeHtml;
			continue;
		}
		holes.push(transformText(item));
		texts.push("");
	}
	const isVoid = VOID_TAGS.has(tag);
	if (isVoid && holes.length > 0) return null;
	const openHtml = "<" + tag + attrHtml + ">";
	const closeHtml = isVoid ? "" : "</" + tag + ">";
	return { tag, openHtml, closeHtml, texts, holes, attrs };
}
function parseTplFromCall(item) {
	let k = 0;
	while (k < item.length && item[k] !== "(") k++;
	if (k >= item.length) return null;
	if (item.slice(0, k).trim() !== "jsx") return null;
	const end = skipBalanced(item, k);
	if (item.slice(end).trim() !== "") return null;
	const inner = item.slice(k + 1, end - 1);
	const args = splitTopLevel(inner);
	if (args.length !== 2) return null;
	return parseTpl(args[0], args[1]);
}
function transformCall(tagExpr, propsExpr) {
	const tpl = parseTpl(tagExpr, propsExpr);
	if (tpl === null) return null;
	return (
		"__jsxTpl(" +
		JSON.stringify(tpl.tag) +
		"," +
		JSON.stringify(tpl.openHtml) +
		"," +
		JSON.stringify(tpl.closeHtml) +
		"," +
		JSON.stringify(tpl.texts) +
		",[" +
		tpl.holes.join(",") +
		"]," +
		(tpl.attrs.length > 0 ? JSON.stringify(tpl.attrs) : "null") +
		")"
	);
}
function transformText(s) {
	let out = "";
	let i = 0;
	while (i < s.length) {
		const c = s[i];
		if (c === "'" || c === '"') {
			const j = skipString(s, i);
			out += s.slice(i, j);
			i = j;
			continue;
		}
		if (c === BT) {
			const j = skipTemplate(s, i);
			out += s.slice(i, j);
			i = j;
			continue;
		}
		if (c === "/" && (s[i + 1] === "/" || s[i + 1] === "*")) {
			const j = skipComment(s, i);
			out += s.slice(i, j);
			i = j;
			continue;
		}
		if (isIdentStart(c)) {
			let j = i + 1;
			while (j < s.length && isIdentChar(s[j])) j++;
			const ident = s.slice(i, j);
			if (ident === "jsx") {
				let k = j;
				while (
					k < s.length &&
					(s[k] === " " || s[k] === TAB || s[k] === NL || s[k] === String.fromCharCode(13))
				)
					k++;
				const prevChar = out.length > 0 ? out[out.length - 1] : "";
				if (s[k] === "(" && prevChar !== ".") {
					const end = skipBalanced(s, k);
					const inner = s.slice(k + 1, end - 1);
					const args = splitTopLevel(inner);
					const rewritten = args.length === 2 ? transformCall(args[0], args[1]) : null;
					if (rewritten !== null) out += rewritten;
					else out += "jsx(" + transformText(inner) + ")";
					i = end;
					continue;
				}
			}
			out += ident;
			i = j;
			continue;
		}
		out += c;
		i++;
	}
	return out;
}
export function transformSource(text) {
	if (!text.includes("jsx(") && !text.includes("jsx (")) return text;
	const out = transformText(text);
	if (out === text) return text;
	return importLine() + out;
}
const jsxTplPlugin = {
	name: "jsx-tpl",
	setup(build) {
		build.onLoad({ filter: /\.(tsx|ts|jsx|js|mjs)$/ }, (args) => {
			const p = args.path;
			if (
				p.includes("node_modules") ||
				p.includes("/packages/safe-ui/src/") ||
				p.includes("/packages/safe-ssr/src/") ||
				p.includes("/packages/safe-ts/src/") ||
				p.includes("jsx-tpl-plugin")
			)
				return undefined;
			const text = readFileSync(p, "utf8");
			const out = transformSource(text);
			if (out === text) return undefined;
			console.error("[jsx-tpl] transformed " + p);
			return { contents: out, loader: p.endsWith("x") ? "tsx" : "ts" };
		});
	},
};
export function createJsxTplPlugin(specifier) {
	runtimeSpecifier = specifier;
	return jsxTplPlugin;
}
export default jsxTplPlugin;
