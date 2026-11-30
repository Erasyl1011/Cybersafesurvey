export function el(tagName, options = {}) {
  const node = document.createElement(tagName);
  if (options.className) node.className = options.className;
  if (options.text !== undefined && options.text !== null) node.textContent = String(options.text);
  if (options.attrs) for (const [name,value] of Object.entries(options.attrs)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(name, value === true ? '' : String(value));
  }
  if (options.style) for (const [name,value] of Object.entries(options.style)) node.style[name] = value;
  if (options.children) append(node, ...options.children);
  return node;
}

export function append(parent, ...children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

export function actionButton(label, action, className = 'btn', attrs = {}) {
  return el('button',{className,text:label,attrs:{type:'button','data-action':action,...attrs}});
}
