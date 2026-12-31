title = `Sign Pictures`;
canvas.scalingMode = ScalingMode.STRETCH;

const ALL_EXISTING_SIGNS = ["TakeWord","Hyponym","Hypernym","Synonym","ReverseRoles","Negation","Store","Load","Tense","Quote","PhoneticQuote","Ordinal","Occurrences","Possessive","PossessedObject","Adverbify","Subject","Object","Degree","Characteristic","The","A","Some","It","That","Those","This","These","PluralThey","He","SingularThey","She","People","Man","Person","Woman","Way","Thing","Amount","Total","Microwave","Sign","Word","Back","Time","House","Place","Reason","Mind","Autism","Ape","Part","All","Any","Every","Each","Many","Much","Both","Neither","Either","Good","Bad","Better","Best","Hard","Easy","Real","Left","Right","Up","Down","Big","Small","Long","Short","Happy","Sad","Nice","Mean","Kind","New","Old","Even","Odd","Able","Lone","Fast","Slow","Full","Exact","Fun","Yes","No","Not","As","Again","Then","Just","Very","So","Here","There","There","Ever","Over","Under","Around","Through","Above","Below","In","Out","On","Off","With","About","By","At","Of","From","Between","To","For","More","Less","Most","Least","Similar","Close","Far","Same","Enough","Day","Night","Week","Month","Second","Minute","Hour","Year","Now","Before","After","Ready","Yet","Until","Still","Next","Previous","Want","Need","Think","Know","Remember","Forget","Get","Give","Take","Put","Can","May","Should","Would","Say","Have","Love","Go","Come","Be","Make","Miss","Fail","Do","Like","Learn","Design","Believe","Feel","Try","Consider","Work","Choose","Use","Keep","Ask","Tell","Wonder","Bet","Look","Send","Hope","Wish","Guess","Sense","Help","Happen","Listen","Leave","See","Write","Type","Read","Talk","Sleep","Call","Die","Stop","Break","Play","If","Else","Cause","And","Or","But","True","False","Than","Who","What","When","Where","Why","How","Which"];
console.error(ALL_EXISTING_SIGNS.filter(name => !signs[name]));

const padSign = sign => Sign.sequence([
	REST_SIGN.for(0.5),
	sign.PureThen.is.for(0.2),
	REST_SIGN.for(0.5)
]);

const signSentence = sentence => {
	const steps = sentence.split(" ").map(x => {
		const sign = signs[x];
		const present = sign.PureThen.is.for(0.2);
		return { sign, present };
	});
	selectedSign = steps.map(sign => sign.sign);
	signPresentation.set(selectedSign, steps.map(sign => sign.present));
};

const presentSign = sign => {
	if (typeof sign === "function")
		return Sign.sequence(Array.dim(3).map((_, i) => sign(i + 1)));

	return sign;
};

const signPresentation = new WeakMap();
let selectedSign = [Object.values(signs).at(-1)];
signSentence("What Be The Over All Thing I Be Try Now Tense To Do Here Good Ask Object I Just Want People To Get That Talk Now Tense Use Now Tense Sign Sign Just May Be The Best Thing Ever Make Before Tense Do Not You Think");

const SEARCH_PATH_GRANULARITY = 10;

let search = {
	active: false,
	left: null,
	right: null,
	activePath: null
};

const startSearch = () => {
	if (search.active) return;
	const left = [];
	search = {
		active: true,
		right: [],
		left,
		activePath: left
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

const getSignPaths = (sign, sampleRate = 10) => {
	const sampleCount = Math.floor(sampleRate * Math.max(1, sign.duration));
	const poses = Array.dim(sampleCount)
		.map((_, i) => sign.sample(sign.duration * i / (sampleCount - 1)));
	
	const getHandPath = (hand, getPosition) => {
		return poses
			.filter(pose => !pose[hand].default)
			.map(pose => {
				const point = getPosition(pose[hand].position);
				return scene.camera.lens.project(point);
			});
	};
	return {
		left: getHandPath("left", position => reflect.times(position)),
		right: getHandPath("right", position => position)
	};
};

const resample = (curve, samples) => {
	if (samples === 1)
		return [Vector2.avg(curve[0], curve.at(-1))];

	const lengths = curve.slice(1).map((p, i) => Vector2.dist(p, curve[i]));
	const totalLength = Number.sum(lengths);
	const stepSize = totalLength / (samples - 1);
	
	let accumulatedLength = 0;
	const points = [curve[0]];
	for (let i = 0; i < lengths.length; i++) {
		const start = curve[i];
		const end = curve[i + 1];
		const length = lengths[i];

		if (length.equals(0)) continue;

		accumulatedLength += length;
		
		while (accumulatedLength > stepSize - Operable.EPSILON) {
			accumulatedLength -= stepSize;
			const t = accumulatedLength / length;
			points.push(Vector2.lerp(end, start, t));
		}
	}

	while (points.length < samples)
		points.push(curve.at(-1));

	return { totalLength, lengths, points };
};

const compareCurves = (obs, exp) => {
	const allow = (error, range, degree) => 1 / (1 + Math.max(Math.abs(error) / range - 1, 0)) ** degree;

	const compare = diff => Number.avg(
		obs.points
			.slice(1)
			.map((v, i) => Math.abs(diff(
				v.minus(obs.points[i]),
				exp.points[i + 1].minus(exp.points[i])
			)))
	);

	const shift = Vector2.avg(exp.points).minus(Vector2.avg(obs.points));

	const stillObs = obs.totalLength.equals(0);
	const stillExp = exp.totalLength.equals(0);
	let scaleDelta, angleDelta = 0;
	if (stillObs && stillExp) {
		scaleDelta = 0;
	} else if (stillObs && !stillExp) {
		scaleDelta = Math.abs(obs.totalLength - exp.totalLength) / 50;
	} else if (!stillObs && stillExp) {
		return -Infinity;
	} else {
		angleDelta = compare((a, b) => Geometry.signedAngularDist(a.angle, b.angle));
		scaleDelta = compare((a, b) => {
			const e = 0.01;
			const magA = a.mag;
			const magB = b.mag;
			return 1 - (magA / (e + magB) + magB / (e + magA)) / 2;
		});
	}
	
	const scaleError = allow(scaleDelta, 0.2, 2);
	const angleError = allow(angleDelta, 0.2, 5);
	const shiftError = allow(shift.mag, 50, 4) * allow(shift.mag, 0.1, 0.001);
  
	return scaleError * angleError * shiftError;
};

const matchHand = (exp, obs) => {
	if (!exp.length && !obs.length) return 0;
	if (!exp.length || !obs.length) return -Infinity;

	const samples = Math.max(exp.length, obs.length);

	obs = resample(obs, samples);
	exp = resample(exp, samples);

	return compareCurves(obs, exp);
};

const matchSign = (sign, paths) => {
	const { left, right } = getSignPaths(sign);

	const leftScore = matchHand(left, paths.left);
	const rightScore = matchHand(right, paths.right);

	return (leftScore + rightScore) / 2;
};

const runSearch = () => {
	const matches = Object.values(signs)
		.map(sign => {
			const presentedSign = presentSign(sign);
			const swappedSign = presentedSign.swap;
			const swappedSearch = { right: search.left, left: search.right };
			
			const score = Math.max(
				matchSign(presentedSign, search),
				matchSign(swappedSign, search),
				matchSign(presentedSign, swappedSearch),
				matchSign(swappedSign, swappedSearch)
			);
			return { sign, score };
		})
		.sort((a, b) => b.score - a.score)
		.filter(sign => sign.score > 0);

	// ui.textMode = TextMode.TOP_LEFT;
	// ui.draw(Color.BLACK).text(Font.Arial20, matches.map(m => `${getSignName(m.sign)}: ${m.score}`).join("\n"), width * 0.5, 10);

	return matches
		.map(match => match.sign);
};

const stopSearch = () => {
	if (!search.active) return;
	search.active = false;

	return runSearch();
};


setupUI();


const VIEW_CENTER = new Vector3(0, 3, 0);
scene.camera.direction = Vector3.backward;
scene.camera.position = VIEW_CENTER.minus(scene.camera.direction.times(60));

const circles = [
	[SMALL_CIRCLE, Color.SKY_BLUE],
	[BIG_CIRCLE, Color.ORANGE],
	[SHOULDER_CIRCLE, Color.LIME],
	[NEAR_CIRCLE, Color.MAGENTA]
];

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
	{ // update lens viewport
		const x = $("#menu").getBoundingClientRect().width / innerWidth;
		scene.camera.lens.uvBox = new Rect(x, 0, 1 - x, 1);
	}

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
		
		const toRender = signPresentation.get(selectedSign) ?? selectedSign
			.map(sign => padSign(presentSign(sign)));
		const totalDuration = Number.sum(
			toRender.map(sign => sign.duration)
		);
		const relativeTime = (time - lastSwitchTime) % totalDuration;
		let progress = 0;
		let activeSign;
		for (let i = 0; i < toRender.length; i++) {
			const end = progress + toRender[i].duration;
			if (relativeTime <= end) {
				activeSign = i;
				break;
			}
			progress = end;
		}
		const pose = Sign.sequence(toRender).sample(relativeTime);
		if (pose) {
			drawBody(pose);
			debugSign(selectedSign[activeSign]);
		}


		if (lastSign !== selectedSign) {
			lastSwitchTime = time;
		}

		lastSign = selectedSign;

		const changeDirection = change => {
			const distance = Vector3.dist(scene.camera.position, VIEW_CENTER);
			scene.camera.direction = change(scene.camera.direction);
			scene.camera.position = VIEW_CENTER.minus(scene.camera.direction.times(distance));
		};

		if (keyboard.pressed("r"))
			changeDirection(dir => dir.rotatedXZ(0.03));
		
		if (keyboard.pressed("u"))
			changeDirection(dir => dir.rotatedYZ(0.03));

		if (keyboard.pressed("s"))
			changeDirection(() => Vector3.backward);

		ui.textMode = TextMode.TOP_RIGHT;
		const name = getSignName(selectedSign[activeSign]);
		ui.draw(Color.BLACK).text(
			new Font(60, "GFS Didot"),
			name.replace("#", "1, 2, 3"),
			width - 20, 20
		);

		const def = getDefinition(selectedSign[activeSign]);
		if (def) {
			ui.textMode = TextMode.BOTTOM_LEFT;
			ui.draw(Color.BLACK).text(
				new Font(25, "Quicksand"),
				`Effect:\n${def}`,
				scene.camera.lens.viewport.x + 20,
				height - 20
			);
		}

		if (search.active) {
			const drawPath = (color, path) => {
				if (path.length) ui.draw(color).circle(path[0], 4);
				ui.stroke(color, 2).connector(path);
				if (path.length >= 2)
					ui.stroke(color, 2).arrow(path.at(-2), path.at(-1));
			};
			drawPath(Color.RED, search.left);
			drawPath(Color.LIME, search.right);

			const point = mouse.screen.get();
			ui.stroke(Color.BLACK).circle(point, 5);
			ui.draw(Color.BLACK).circle(point, 2);

			if (scene.camera.lens.viewport.containsPoint(point)) {
				if (mouse.justPressed("Left"))
					search.activePath.splice(0, Infinity);
	
				if (mouse.pressed("Left")) {
					const last = search.activePath.at(-1);
					if (!last || Vector2.dist(last, point) > SEARCH_PATH_GRANULARITY)
						search.activePath.push(point);
				}
	
				if (mouse.justReleased("Left"))
					search.activePath = search.activePath === search.left ? search.right : search.left;
	
				if (keyboard.justPressed("Escape") || mouse.justPressed("Right")) {
					search.left = [];
					search.right = [];
					search.activePath = search.right;
				}
			}

			// runSearch();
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