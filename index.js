title = `Sign Pictures`;
canvas.scalingMode = ScalingMode.STRETCH;

const ALL_EXISTING_SIGNS = ["TakeWord","Hyponym","Hypernym","Synonym","ReverseRoles","Negation","Store","Load","Tense","Quote","PhoneticQuote","Ordinal","Occurrences","Possessive","PossessedObject","Adverbify","Subject","Object","Degree","Characteristic","The","A","Some","It","That","Those","This","These","PluralThey","He","SingularThey","She","People","Man","Person","Woman","Way","Thing","Amount","Total","Microwave","Sign","Word","Back","Time","House","Place","Reason","Mind","Autism","Ape","Part","All","Any","Every","Each","Many","Much","Both","Neither","Either","Good","Bad","Better","Best","Hard","Easy","Real","Left","Right","Up","Down","Big","Small","Long","Short","Happy","Sad","Nice","Mean","Kind","New","Old","Even","Odd","Able","Lone","Fast","Slow","Full","Exact","Fun","Yes","No","Not","As","Again","Then","Just","Very","So","Here","There","There","Ever","Over","Under","Around","Through","Above","Below","In","Out","On","Off","With","About","By","At","Of","From","Between","To","For","More","Less","Most","Least","Similar","Close","Far","Same","Enough","Day","Night","Week","Month","Second","Minute","Hour","Year","Now","Before","After","Ready","Yet","Until","Still","Next","Previous","Want","Need","Think","Know","Remember","Forget","Get","Give","Take","Put","Can","May","Should","Would","Say","Have","Love","Go","Come","Be","Make","Miss","Fail","Do","Like","Learn","Design","Believe","Feel","Try","Consider","Work","Choose","Use","Keep","Ask","Tell","Wonder","Bet","Look","Send","Hope","Wish","Guess","Sense","Help","Happen","Listen","Leave","See","Write","Type","Read","Talk","Sleep","Call","Die","Stop","Break","Play","If","Else","Cause","And","Or","But","True","False","Than","Who","What","When","Where","Why","How","Which"];
console.error(ALL_EXISTING_SIGNS.filter(name => !signs[name]));

const padSign = sign => Sign.sequence([
	REST_SIGN.for(0.5),
	sign,
	REST_SIGN.for(0.5)
]);

const signSentence = sentence => {
	return Sign.sequence(
		sentence.split(" ").map(x => signs[x].Then.is.all)
	).All(sign => sign.for(sign.duration * 0.7));
};

const presentSign = sign => {
	if (typeof sign === "function")
		return Sign.sequence(Array.dim(3).map((_, i) => sign(i + 1)));

	return sign;
};

let selectedSign = signSentence("Talk Now Tense Use Now Tense Sign Sign Just May Be The Best Thing Ever Make Before Tense Do Not You Think");
// let selectedSign = Object.values(signs).at(-1);

const SEARCH_PIXEL_SIZE = 7;
const SEARCH_PEN_RADIUS = 20;

let search = {
	active: false,
	grid: null,
	canvas: null
};

const startSearch = () => {
	if (search.active) return;
	search = {
		active: true,
		canvas: new Frame(width, height),
		grid: Array.dim(width / SEARCH_PIXEL_SIZE, height / SEARCH_PIXEL_SIZE)	
			.fill(false)
	};
};

const getPoseHands = ({ left, right }) => {
	const result = [];
	if (!right.default)
		result.push(new Sphere(right.position, PALM_HEIGHT));
	if (!left.default)
		result.push(new Sphere(reflect.times(left.position), PALM_HEIGHT));
	return result;
};

const getSignHands = (sign, sampleRate = 10) => {
	const sampleCount = Math.floor(sampleRate * Math.max(1, sign.duration));
	return Array.dim(sampleCount)
		.map((_, i) => sign.sample(sign.duration * i / (sampleCount - 1)))
		.flatMap(getPoseHands);
};

const matchSign = (sign, rays) => {
	const hands = getSignHands(sign);

	const intersectedHands = new Set();
	const intersectedRays = new Set();

	for (const ray of rays) {
		const hit = Geometry.rayCast(...ray, hands);
		if (!hit) continue;
		intersectedHands.add(hit.hitShape);
		intersectedRays.add(ray);
	}

	const rayRate = intersectedRays.size / rays.length;
	const handRate = intersectedHands.size / hands.length;

	return rayRate * handRate;
};

const runSearch = () => {
	const rays = [];
	search.grid.forEach((v, x, y) => {
		if (!v) return;

		const loc = new Vector2(x, y).plus(0.5).times(SEARCH_PIXEL_SIZE);
		const ro = scene.camera.position;
		const rd = scene.camera.lens.getViewDirection(loc);

		rays.push([ro, rd]);
	});

	const matches = Object.values(signs)
		.map(sign => {
			const presentedSign = presentSign(sign);
			const scoreA = matchSign(presentedSign, rays);
			const scoreB = matchSign(presentedSign.swap, rays);
			const score = Math.max(scoreA, scoreB);
			return { sign, score };
		})
		.sort((a, b) => b.score - a.score)
		.filter(sign => sign.score);

	// ui.textMode = TextMode.TOP_LEFT;
	// ui.draw(Color.BLACK).text(Font.Arial20, matches.map(m => `${getSignName(m.sign)}: ${m.score}`).join("\n"), width * 0.4, 10);

	return matches
		.map(match => match.sign);
};

const stopSearch = () => {
	if (!search.active) return;
	search.active = false;

	return runSearch();
};


setupUI();


scene.camera.position = new Vector3(0, -3, 60);
scene.camera.direction = Vector3.backward;
scene.camera.lens.uvBox = new Rect(0.3, 0, 0.7, 1);

const circles = [
	[SMALL_CIRCLE, Color.SKY_BLUE],
	[BIG_CIRCLE, Color.ORANGE],
	[SHOULDER_CIRCLE, Color.LIME],
	[NEAR_CIRCLE, Color.MAGENTA]
];

// const sign = Sign.sequence(
// 	"the same thing".split(" ").map(word => signs[word.capitalize()])
// );

// const cellSize = Math.sqrt((width * height) / allSigns.length) * 0.9;
const signPlane = new Plane(Vector3.forward, 0);

// const sign = allSigns.at(-1).sign.repeat(1);

const screenToWorld = screen => {
	const rayDirection = scene.camera.lens.getViewDirection(screen);
	return Geometry.rayCast(scene.camera.position, rayDirection, [signPlane]).hitPoint;
};

const worldSize = (center, axis) => {
	const toEdge = axis.times(cellSize / 2);
	const lo = screenToWorld(center.minus(toEdge));
	const hi = screenToWorld(center.plus(toEdge));
	return Math.abs(hi.minus(lo).dot(axis));
};

// {
// 	let x = 0;
// 	let y = 0;
// 	for (const sign of allSigns) {
// 		const cellCenter = new Vector2(x, y).plus(cellSize / 2);
// 		sign.position = screenToWorld(cellCenter);
// 		const worldWidth = worldSize(cellCenter, Vector3.right);
// 		const worldHeight = worldSize(cellCenter, Vector3.down);
// 		sign.dimension = Math.min(worldWidth, worldHeight);
// 		sign.screen = new Vector2(x, y);

// 		x += cellSize;
// 		if (x + cellSize > width) {
// 			x = 0;
// 			y += cellSize;
// 		}
// 	}
// }

const BOX_SIZE = ARM_LENGTH * 2 + SHOULDER_WIDTH;

const debugSign = sign => {
	if (typeof sign === "function")
		sign = sign(1);

	if (sign.duration > 5) return;

	const debugArm = (arm, left, color) => {
		let arc = arm.rightFrames
			.filter(frame => !frame.default)
			.map(frame => frame.position)
			.map(pos => left ? reflect.times(pos) : pos);

		arc = arc.filter((point, i) => {
			const next = arc[(i + 1) % arc.length];
			if (point.equals(next)) return false;
			return true;
		});

		if (!arc.length) return;

		renderer.stroke(color, 0.5).connector(arc.slice(0, -1));
	
		if (arc.length >= 2)
			renderer.stroke(color, 1).arrow(arc.at(-2), arc.at(-1));
	};

	debugArm(sign.left.swap, true, Color.RED);
	debugArm(sign.right, false, Color.LIME);
};

let lastSign = REST_SIGN;
let lastSwitchTime = 0;

intervals.continuous(time => {
	renderer.drawThrough(scene.camera, () => {
		scene.camera.position.z += Math.sign(mouse.wheelDelta) * 5;
		renderer.light(Color.GRAY).ambient();
		renderer.light(Color.GRAY).directional(new Vector3(-0.3, 1, -0.5).normalized);

		const time = performance.now() / 1000 * 60 * 0.01;

		// let currRenderedSign = renderedSign;
		// let currSign = sign;

		// if (false) for (const { name, sign, renderedSign, dimension, position, screen: { x, y } } of allSigns) {
		// 	const rect = new Rect(x, y, cellSize, cellSize);
		// 	ui.textMode = TextMode.TOP_LEFT;
		// 	ui.draw(Color.BLACK).text(Font.Arial20, name, x + 4, y + 4);
		// 	ui.stroke(Color.BLACK).rect(rect);

		// 	renderer.save();
		// 	renderer.translate(position);
		// 	renderer.scale(dimension / BOX_SIZE);
		// 	const angle = Math.sin(time) * 0.5;
		// 	renderer.rotate(Vector3.y(angle));

		// 	renderedSign.draw(time % renderedSign.duration);

		// 	debugSign(sign);

		// 	renderer.restore();

		// 	if (rect.containsPoint(mouse.screen) && sign !== signs.empty) {
		// 		currRenderedSign = renderedSign;
		// 		currSign = sign;

		// 		ui.draw(new Color(0, 0, 0, 0.3)).rect(rect);
		// 	}
		// }
		
		const presentedSign = presentSign(selectedSign);
		const renderedSign = padSign(presentedSign);
		const pose = renderedSign.sample((time - lastSwitchTime) % renderedSign.duration);
		if (pose) drawBody(pose);

		// for (const hand of getSignHands(presentedSign))
		// 	renderer.draw(Color.BLUE).sphere(hand);

		debugSign(selectedSign);

		if (lastSign !== selectedSign) {
			lastSwitchTime = time;
		}

		lastSign = selectedSign;

		if (keyboard.pressed("r")) {
			const distance = scene.camera.position.mag;
			scene.camera.direction.rotateXZ(0.03);
			scene.camera.position = scene.camera.direction.times(-distance);
		}

		ui.textMode = TextMode.TOP_RIGHT;
		ui.draw(Color.BLACK).text(
			Font.Arial30,
			getSignName(selectedSign)
				.replace("#", "1, 2, 3"),
			width - 10, 10
		);

		if (search.active) {
			ui.save();
			ui.alpha = 0.3;
			// ui.image(Texture.grayScale(search.grid.map(x => +x))).rect(0, 0, search.canvas.width, search.canvas.height);
			ui.image(search.canvas).default(0, 0);
			ui.restore();

			const pen = new Circle(mouse.screen, SEARCH_PEN_RADIUS);
			ui.stroke(Color.BLACK).circle(pen);
			if (mouse.pressed("Left")) {
				search.canvas.renderer.draw(Color.RED).circle(pen);
				
				const cellCenter = pen.position.over(SEARCH_PIXEL_SIZE);
				const cellRadius = pen.radius / SEARCH_PIXEL_SIZE;
				for (let ox = -cellRadius; ox <= cellRadius; ox++)
				for (let oy = -cellRadius; oy <= cellRadius; oy++) {
					if (ox ** 2 + oy ** 2 > cellRadius ** 2)
						continue;
					const x = Math.floor(cellCenter.x + ox);
					const y = Math.floor(cellCenter.y + oy);
					if (x in search.grid && y in search.grid[x])
						search.grid[x][y] = true;
				}
			}
		}

		// for (let n = 0; n < 2; n++) {
		// 	for (const [circle, color] of circles) {
		// 		const SAMPLES = 40;
		// 		renderer.stroke(color, 1).polygon(Array.dim(SAMPLES).map((_, i) => {
		// 			const point = circle.at(2 * i / SAMPLES);
		// 			if (n === 1) return reflect.times(point);
		// 			return point;
		// 		}));
		// 	}
		// }
	});

	// for (let t = 0; t < 1; t += 0.001) {
	// 	const y = overshoot(t);
	// 	ui.draw(Color.BLACK).circle(
	// 		t * 100, y * 100, 3
	// 	);
	// }
}, IntervalFunction.AFTER_UPDATE);