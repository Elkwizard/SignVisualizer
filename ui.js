document.addEventListener("wheel", e => {
	e.stopImmediatePropagation();
});

const $ = query => document.querySelector(query);
const $$ = query => [...document.querySelectorAll(query)];
const create = (tag, cls = "", text = "") => {
	const result = document.createElement(tag);
	result.className = cls;
	if (Array.isArray(text)) {
		for (const child of text)
			result.append(child);
	} else {
		result.textContent = text;
	}
	return result;
};

const sortObject = (object, sort) => {
	return Object.fromEntries(Object.entries(object).sort(sort));
};

const showSignLists = (...lists) => {
	$("#signs").innerHTML = "";
	for (const list of lists) {
		for (const name in list) {
			const section = create("section");
			const signs = list[name];
			if (name) {
				const h2 = create("h2", "", name);
				section.appendChild(h2);
			}
			const ul = create("ul");
			section.appendChild(ul);
			for (const sign of signs) {
				const button = create("li", "sign", getDualName(sign));
				button.addEventListener("mouseenter", () => {
					if (getDual(sign)) {
						selectedSign = [getPrimaryDual(sign), getSecondaryDual(sign)];
					} else {
						selectedSign = [sign];
					}
				});
				ul.appendChild(button);
			}
			$("#signs").appendChild(section);
		}
	}
};

const showSignsBy = criterion => {
	const categories = { };
	for (const sign of Object.values(signs))
		for (const key of criterion(sign))
			(categories[key] ??= []).push(sign);
	showSignLists(categories);
};

const showCategorizedSigns = () => {
	const MISC = "Miscellaneous";
	const categories = { [MISC]: [] };
	for (const variants of getVariantSets()) {
		const ordered = [...new Set([...variants].map(getPrimaryDual))];
		const category = ordered.length > 1 ? `Derived from [${getDualName(ordered[0])}]` : MISC;
		(categories[category] ??= []).push(...ordered);
	}
	const sorted = sortObject(categories, ([, a], [, b]) => {
		return b.length - a.length;
	});
	showSignLists(...Object.entries(sorted).map(([name, signs]) => {
		return signs.length > 4 ? { [name]: signs } : { "": signs };
	}));
};

const showAllSigns = () => {	
	showSignLists({ "": Object.values(signs) });
};

const setupUI = () => {
	showCategorizedSigns();

	$("#title").addEventListener("click", showCategorizedSigns);

	const syncSearching = () => document.body.classList.toggle("searching", search.active);
	$("#startSearch").addEventListener("click", () => {
		startSearch();
		syncSearching();
	});
	$("#stopSearch").addEventListener("click", () => {
		const matches = stopSearch();
		showSignLists({ "Search Results": matches });
		syncSearching();
	});
};
