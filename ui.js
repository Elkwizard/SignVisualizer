document.addEventListener("wheel", e => {
	e.stopImmediatePropagation();
});

const $ = query => document.querySelector(query);
const $$ = query => [...document.querySelectorAll(query)];
const create = (tag, cls, text = "") => {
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

const showSignLists = lists => {
	$("#signs").innerHTML = "";
	for (const name in lists) {
		const section = create("section");
		if (name) section.appendChild(create("h2", "", name));
		section.appendChild(create("ul", "", lists[name].map(sign => {
			const button = create("li", "sign", getDualName(sign));
			button.addEventListener("mouseenter", () => {
				if (getDual(sign)) {
					selectedSign = [getPrimaryDual(sign), getSecondaryDual(sign)];
				} else {
					selectedSign = [sign];
				}
			});
			return button;
		})));
		$("#signs").appendChild(section);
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
		const category = ordered.length > 1 ? getDualName(ordered[0]) : MISC;
		(categories[category] ??= []).push(...ordered);
	}
	showSignLists(categories);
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
