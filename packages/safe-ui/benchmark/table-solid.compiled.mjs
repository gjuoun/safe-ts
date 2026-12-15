import { ssr as _$ssr } from "solid-js/web";
import { escape as _$escape } from "solid-js/web";
var _tmpl$ = ["<div><h1>", "</h1><table><tbody>", "</tbody></table></div>"],
  _tmpl$2 = ["<tr><td>", "</td><td>", "</td><td>", "</td></tr>"];
export function Table(props) {
  return _$ssr(_tmpl$, "Count " + _$escape(props.rows.length), _$escape(props.rows.map(r => _$ssr(_tmpl$2, _$escape(r.id), _$escape(r.name), _$escape(r.value)))));
}