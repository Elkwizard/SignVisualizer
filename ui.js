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
			const signs = new Set(list[name].map(Duality.primary));
			if (name) {
				const h2 = create("h2", "", name);
				section.appendChild(h2);
			}
			const ul = create("ul");
			section.appendChild(ul);
			for (const sign of signs) {
				const button = create("li", "sign", getDualName(sign));
				button.addEventListener("mouseenter", () => {
					selectedSign = Duality.versions(sign);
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
	const META = "Meta";
	const categories = { [META]: [], [MISC]: [] };
	const variantSets = [
		...getVariantSets(),
		Object.values(signs).filter(getMetaDefinition)
	]
		.map(variants => {
			return [...new Set([...variants].map(Duality.primary))];
		});
	const signToSet = new Map();
	for (const variants of variantSets) {
		for (const variant of variants) {
			const set = signToSet.get(variant);
			if (variants.length > (set?.length ?? 0))
				signToSet.set(variant, variants);
		}
	}
	for (const ordered of variantSets) {
		const included = ordered.filter(sign => signToSet.get(sign) === ordered);
		const sign = included[0];
		let category = MISC;
		if (getMetaDefinition(sign)) {
			category = META;
		} else if (included.length > 1) {
			category = `Derived from [${getSignName(sign)}]`;
		}
		
		(categories[category] ??= []).push(...included);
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

const showSignFacts = sign => {
	const signData = $("#overlay").dataset;
	const name = getSignName(sign);
	if (signData.sign === name) return;
	signData.sign = name;
	$("#signName").textContent = name.replace("#", "1, 2, 3");
	$("#signDefinition").textContent = getDefinition(sign) ?? "";
};

const setupUI = () => {
	showCategorizedSigns();

	$("#title").addEventListener("click", showCategorizedSigns);

	$("#showPaths").addEventListener("change", function () {
		showPaths = !!this.checked;
	});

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
