const toDebug = [];
Object.defineProperty(window, "k", {
	set: v => toDebug.push(v),
	get: () => b => ({ set _(v) { k = [v, b]; } })
});
const debug = (() => {
	const old = console.log;
	console.log = () => { };
	return () => console.log = old;
})();

const bent = (back, across = 0) => new Vector3(-1, across, -back);

const ARC_SAMPLES = 16;

const arc = (start, end, away, size, createFrame) => {
	const chordCenter = Vector3.avg([start, end]);
	const right = start.minus(end).normalized;
	const up = right.cross(away).cross(right).normalized;
	const chordLength = Vector3.dist(start, end) / 2;
	const radius = chordLength / Math.sin(size / 2);
	const ignoredRadius = radius * Math.cos(size / 2);
	const center = chordCenter.minus(up.times(ignoredRadius));

	const dt = 1 / ARC_SAMPLES;

	const result = [];
	for (let i = 0; i < ARC_SAMPLES; i++) {
		const t = i / (ARC_SAMPLES - 1);
		const theta = (Math.PI - size) / 2 + t * size;
		const x = Math.cos(theta);
		const y = Math.sin(theta);

		const out = up.times(y).plus(right.times(x));
		const along = up.times(x).plus(right.times(-y));
		const position = center.plus(out.times(radius));

		result.push({
			ease: Interpolation.linear,
			...createFrame({ out, along, t, position }),
			position,
			in: dt / 2,
			out: dt / 2
		});
	}
	return result;
};

class Aspect {
	constructor(name, split, join) {
		this.name = name;
		this.split = a => {
			console.log("split", this.name, split);
			return split(a);
		};
		this.join = (a, b) => {
			console.log("join", this.name, join);
			return join(a, b);
		};
	}
	mapJoin(fn) {
		return this.compose(new Aspect(
			`map<${fn}>`,
			whole => whole,
			(_, part) => fn(part)
		));
	}
	lift(fn) {
		return whole => this.join(whole, fn(this.split(whole)));
	}
	compose(aspect) {
		return new Aspect(
			`${this.name} ∘ ${aspect.name}`,
			whole => this.split(aspect.split(whole)),
			(whole, part) => aspect.join(whole, this.join(aspect.split(whole), part))
		);
	}
	static involution(name, split) {
		return new Aspect(name, split, (_, portion) => split(portion));
	}
}

class SignAspect extends Aspect {
	constructor(name, split, join) {
		super(
			name, split,
			(sign, part) => join(sign, part).of(sign, part)
		);
	}
	static involution(name, split) {
		return Aspect.involution(name, sign => split(sign).of(sign));
	}
}

const createConnectionAspect = (name, join) => {
	return new Aspect(
		name,
		sign => sign.end,
		(sign, after) => join(sign, after)
	);
};

const getDualConnectionAspect = (name, aspect) => new Aspect(
	name,
	sign => sign.start
);

const Flag = Enum.define("AUDIBLE", "POSITIONAL");

class SignAspects {
	static LEFT = new SignAspect(
		"Left",
		sign => new Sign(sign.leftFrames, []).of(sign),
		(sign, hand) => Sign.of(hand, sign)
	);
	static RIGHT = new SignAspect(
		"Right",
		sign => new Sign([], sign.rightFrames).of(sign),
		(sign, hand) => Sign.of(sign, hand)
	);
	static SLICE = (start, end) => new SignAspect(
		`Slice(${start}, ${end})`,
		sign => sign.slice(start, end),
		(sign, slice) => {
			const during = sign.slice(start, end);
			const before = sign.slice(0, start);
			const after = sign.slice(end ?? Infinity);
			const toFuse = [
				before, slice.for(during.duration), after
			].filter(Boolean);
			return Sign.sequence(toFuse);
		}
	);
	static START = SignAspects.SLICE(0, 1);
	static HEAD = SignAspects.SLICE(0, -1);
	static END = SignAspects.SLICE(-1);
	static TAIL = SignAspects.SLICE(1);
	static SWAP = SignAspect.involution(
		"Swap",
		sign => new Sign(sign.rightFrames, sign.leftFrames),
	);
	static RAW_BACKWARD = SignAspect.involution(
		"RawBackward",
		sign => new Sign(
			sign.leftFrames.toReversed(),
			sign.rightFrames.toReversed()
		)
	);
	static BACKWARD = SignAspect.involution(
		"Backward",
		sign => {
			const reverse = hand => sign.getHandTiming(hand)(
				...sign[hand].toReversed()
			);
			return new Sign(
				reverse("leftFrames"),
				reverse("rightFrames")
			);
		}
	);
	static ARC_TO = (away, size) => new SignAspect(
		"ArcTo",
		sign => sign.end,
		(sign, end) => Sign.arc(sign, end, away, size)
	);
	static ARC_FROM = (away, size) => new SignAspect(
		"ArcFrom",
		sign => sign.start,
		(sign, start) => Sign.arc(start, sign, away, size)
	);
	static NONE = SignAspects.RIGHT.compose(SignAspects.LEFT);
	static ALL = SignAspect.involution("All", sign => sign);
	static IF = condition => condition ? SignAspects.ALL : SignAspects.NONE;
	
	static PURE_THEN = new SignAspect(
		"PureThen",
		sign => sign.end,
		(sign, after) => Sign.sequence([sign, after])
	);
	static PURE_AFTER = new SignAspect(
		"PureAfter",
		sign => sign.start,
		(sign, before) => Sign.sequence([before, sign])
	);
	static THEN = SignAspects.PURE_THEN.mapJoin(sign => sign.for(1));
	static AFTER = SignAspects.PURE_AFTER.mapJoin(sign => sign.for(1));

	static {
		for (const [name, aspect] of Object.entries(SignAspects)) {
			const makeDescriptor = handle => ({
				get() {
					if (typeof aspect === "function")
						return (...args) => handle(this.getAspect(aspect(...args)));
					return handle(this.getAspect(aspect));
				}
			});

			const camel = name
				.toLowerCase()
				.split("_")
				.map((piece, i) => i ? piece.capitalize() : piece)
				.join("");

			Object.defineProperties(SignAspects.prototype, {
				[camel.capitalize()]: makeDescriptor(actions => actions),
				[camel]: makeDescriptor(actions => actions.value),
			});
		}
	}
}

class SignAspectActions extends SignAspects {
	constructor(aspect, sign) {
		super();
		const self = fn => aspect.lift(fn)(sign);
		self.aspect = aspect;
		self.sign = sign;
		Object.setPrototypeOf(self, new.target.prototype);
		return self;
	}
	get value() {
		return this.aspect.split(this.sign);
	}
	getAspect(aspect) {
		return new SignAspectActions(aspect.compose(this.aspect), this.sign);
	}
	as(sign) {
		return this(() => sign);
	}
	get is() {
		const { aspect, sign } = this;
		const portion = aspect.split(sign);
		return new Proxy({}, {
			get: (_, key) => {
				const value = portion[key];
				if (value instanceof Sign)
					return aspect.join(sign, value);

				return (...args) => aspect.join(sign, value.apply(portion, args));
			}
		});
	}
}

class Sign extends SignAspects {
	constructor(left, right = [...left], flags = new Set()) {
		super();
		[this.leftFrames, this.rightFrames] = alignSequences(left, right);
		this.duration = getSequenceDuration(this.leftFrames);
		this.flags = flags;
	}
	get both() {
		return this.Left.as(this.right.swap);
	}
	get upsideDown() {
		return this.transformedAt(
			Matrix4.scale(new Vector3(1, -1, 1)),
			this.center
		).turnOver;
	}
	get upsideDownMotion() {
		return this.withMotion(this.upsideDown);
	}
	get turn() {
		return this.roll(Math.PI / 2);
	}
	get turnOver() {
		return this.roll(-Math.PI * 0.999);
	}
	get unturnOver() {
		return this.roll(Math.PI * 0.999);
	}
	get unturn() {
		return this.roll(-Math.PI / 2);
	}
	get return() {
		return this.Then.as(this.start);
	}
	get across() {
		return Sign.of(
			this.Left.is.at(this.left.swap.center),
			this.Right.is.at(this.right.swap.center)
		);
	}
	get hand() {
		if (this.leftFrames.length > this.rightFrames.length)
			return "leftFrames";
		return "rightFrames";
	}
	get center() {
		return this.getAverage(frame => frame.position);
	}
	get pointer() {
		return this.getFacingAverage(getPointerFacing);
	}
	get thumb() {
		return this.getFacingAverage(getThumbFacing);
	}
	get palm() {
		return this.getFacingAverage(getPalmFacing);
	}
	get toRightHand() {
		return this.right.center.minus(this.left.center);
	}
	get timing() {
		return this.getHandTiming(this.hand);
	}
	get audible() {
		return this.withFlag(Flag.AUDIBLE);
	}
	get quiet() {
		return this.withoutFlag(Flag.AUDIBLE);
	}
	get positional() {
		return this.withFlag(Flag.POSITIONAL);
	}
	withoutFlag(flag) {
		const flags = new Set(this.flags);
		flags.delete(flag);
		return this.withFlags(flags);
	}
	withFlag(flag) {
		const flags = new Set(this.flags);
		flags.add(flag);
		return this.withFlags(flags);
	}
	withFlags(flags) {
		return new Sign(
			this.leftFrames,
			this.rightFrames,
			flags
		);
	}
	of(...signs) {
		return this.withFlags(
			signs
				.map(sign => sign.flags)
				.reduce((a, b) => a.union(b), new Set())
		);
	}
	slice(a, b) {
		const left = this.leftFrames.slice(a, b);
		const right = this.rightFrames.slice(a, b);
		if (!left.length && !right.length) return null;
		return new Sign(left, right).of(this).quiet;
	}
	getAspect(aspect) {
		return new SignAspectActions(aspect, this);
	}
	getFacingAverage(extract) {
		return this.getAverage(extract).normalized;
	}
	getAverage(extract) {
		const getValues = hand => hand
			.filter(frame => !frame.default)
			.map(extract);
		return Vector3.avg([
			...getValues(this.leftFrames).map(pos => reflect.times(pos)),
			...getValues(this.rightFrames)
		]);
	}
	getHandTiming(hand) {
		return Sign.createTiming(...getSequenceTiming(this[hand]));
	}
	withTiming(left, right = left) {
		return new Sign(
			left(...this.leftFrames),
			right(...this.rightFrames)
		).of(this);
	}
	withTimingOf(sign) {
		return this
			.Left.is.withTiming(sign.left.timing)
			.Right.is.withTiming(sign.right.timing);
	}
	withPartial(sign, ...keys) {
		const partial = frame => Object.fromEntries(
			keys.map(key => [key, frame[key]])
		);
		return this.withFrames(
			sign.rightFrames.map(partial),
			sign.leftFrames.map(partial)
		);
	}
	withMotion(sign) {
		return this.withPartial(sign, "position");
	}
	withPose(sign) {
		return this.withPartial(sign, "position", "pointer", "roll");
	}
	withFrames(framesRight, framesLeft = framesRight) {
		const combine = (curr, rest) => {
			rest = Sign.asFrames(rest);
			if (curr.length < rest.length)
				curr = rest.map(() => curr[0]);

			return curr.map((frame, i) => {
				if (frame.default) return frame;
				return { ...frame, ...rest[i] };
			});
		};

		return new Sign(
			combine(this.leftFrames, framesLeft),
			combine(this.rightFrames, framesRight)
		).of(this);
	}
	map(fnLeft, fnRight = fnLeft) {
		const map = (arr, fn) => arr.map(frame => {
			const changed = fn(frame);

			if (frame.default)
				return {
					...frame,
					in: changed.in,
					out: changed.out,
					ease: changed.ease
				};
			
			return changed;
		});
		return new Sign(
			map(this.leftFrames, fnLeft),
			map(this.rightFrames, fnRight)
		).of(this);
	}
	with(left, right = left) {
		const combine = extra => frame => {
			const toAdd = typeof extra === "function" ? extra(frame) : extra;
			return { ...frame, ...Sign.asFrame(toAdd) };
		};
		return this.map(combine(left), combine(right));
	}
	withHandShape(left, right = left) {
		return this.with({ hand: left }, { hand: right });
	}
	rotateAngle(addAngle, angle, atWrist = true) {
		return this.map(frame => addAngle(frame, angle, atWrist));
	}
	roll(roll, atWrist) {
		return this.rotateAngle(addRoll, roll, atWrist);
	}
	yaw(yaw, atWrist) {
		return this.rotateAngle(addYaw, yaw, atWrist);
	}
	pitch(pitch, atWrist) {
		return this.rotateAngle(addPitch, pitch, atWrist);
	}
	applyChanges(changes) {
		const signs = [this];
		for (const change of changes)
			signs.push(change(signs.at(-1).end));
		return signs;
	}
	unto(...changes) {
		return Sign.composite(...this.applyChanges(changes).reverse());
	}
	to(...changes) {
		return Sign.composite(...this.applyChanges(changes));
	}
	chained(previous) {
		if (this.flags.has(Flag.POSITIONAL))
			return this;
		return this.move(previous.end.center.minus(this.start.center));
	}
	repeat(n = 1, f = sign => sign) {
		const signs = [this];
		while (signs.length < n)
			signs.push(f(signs.at(-1)));
		return Sign.sequence(signs);
	}
	persist(time) {
		return Sign.sequence([this, this.end.for(time)]);
	}
	for(duration) {
		const factor = duration / this.duration;
		return this.map(frame => scaleFrameDuration(frame, factor));
	}
	transformed(matrixRight, matrixLeft = matrixRight) {
		matrixLeft = matrixLeft.under(reflect);
		return this.map(
			pose => transformWrist(pose, matrixLeft),
			pose => transformWrist(pose, matrixRight)
		);
	}
	transformedAt(matrix, point = this.center) {
		return this.transformed(matrix.under(Matrix4.translation(point)));
	}
	spun(angle, point, axis) {
		if (point instanceof Sign) {
			axis = point[axis ?? "pointer"];
			point = point.center;
		} else {
			axis = Vector3[axis ?? "z"](1);
		}

		if (typeof angle === "number")
			angle = axis.times(angle);
		
		return this.transformedAt(
			Matrix4.rotation(angle),
			point
		);
	}
	spunAround(angle, axis, sign) {
		return this.spun(
			sign[axis].times(angle),
			sign.center
		);
	}
	move(displacement, local = false) {
		const move = Matrix4.translation(displacement);
		return this.transformed(move, local ? move.under(reflect) : move);
	}
	along(direction, displacement, local) {
		return this.move(direction.normalized.times(displacement), local);
	}
	at(position) {
		return this.move(position.minus(this.center));
	}
	raise(y) {
		return this.move(Vector3.y(-y));
	}
	lower(y) {
		return this.raise(-y);
	}
	inDirection(getDir, x) {
		return this.with(frame => frame.position.plus(getDir(frame).times(x)));
	}
	palmward(x) {
		return this.inDirection(getPalmFacing, x);
	}
	thumbward(x) {
		return this.inDirection(getThumbFacing, x);
	}
	outward(x) {
		return this.inDirection(getPointerFacing, x);
	}
	inward(x) {
		return this.outward(-x);
	}
	wider(x, axis = "x") {
		const move = Matrix4.translation(
			Vector3[axis]((axis === "y" ? -1 : 1) * x / 2)
		);
		return this.transformed(move, move.inverse);
	}
	narrower(x, axis) {
		return this.wider(-x, axis);
	}
	further(x) {
		const dir = this.toRightHand.normalized;
		const move = Matrix4.translation(dir.times(x / 2));
		return this.transformed(move, move.inverse);
	}
	closer(x) {
		return this.further(-x);
	}
	withDistance(distance) {
		return this.further(distance - this.toRightHand.mag);
	}
	away(z) {
		return this.move(Vector3.z(z));
	}
	arc(...args) {
		return this.start.ArcTo(...args).as(this.end);
	}
	get line() {
		return this.Tail.is.end;
	}
	onChest(...args) {
		return this.at(onChest(...args)).positional;
	}
	onHead(...args) {
		return this.at(onHead(...args)).positional;
	}
	sample(time) {
		const sample = (hand, left) => samplePose(hand, time, pose => ({
			...pose,
			wrist: getSimpleWristInfo(transformWrist(
				pose, left ? reflect : Matrix4.identity()
			), left)
		}));
		const left = sample(this.leftFrames, true);
		const right = sample(this.rightFrames, false);
		return left && right ? { left, right } : null;
	}
	draw(time) {
		if (left && right)
			drawBody(left, right);
	}
	toString() {
		return getSignName(this);
	}
	static of(left, right) {
		return new Sign(
			left.leftFrames,
			right.rightFrames
		).of(left, right);
	}
	static sequence(signs) {
		return new Sign(
			signs.flatMap(sign => sign.leftFrames),
			signs.flatMap(sign => sign.rightFrames)
		).of(...signs);
	}
	static composite(...signs) {
		return Sign.sequence(signs).for(1);
	}
	static keyframed(global, keyframesRight, keyframesLeft = [], flipLeft = false) {
		const frameOf = frame => ({
			in: frame.in ?? global.in ?? 0.5,
			out: frame.out ?? global.out ?? 0.5,
			ease: frame.ease ?? global.ease ?? Interpolation.smooth,
			position: frame.position ?? global.position ?? Vector3.zero,
			pointer: frame.pointer ?? global.pointer ?? Vector3.forward,
			roll: frame.roll ?? global.roll ?? 0,
			toElbow: frame.toElbow ?? global.toElbow ?? Vector3.left,
			hand: frame.hand ?? global.hand ?? HandPosition.FLAT,
			delay: frame.delay ?? global.delay ?? false,
			default: frames.default ?? global.default ?? false
		});

		const result = new Sign(
			Sign.asFrames(keyframesLeft).map(frameOf),
			Sign.asFrames(keyframesRight).map(frameOf)
		);

		if (flipLeft)
			return result.transformed(Matrix4.identity(), reflect);

		return result;
	}
	static simple(frame) {
		if (!Array.isArray(frame)) frame = [frame];
		return Sign.keyframed({}, Sign.untimed(...frame));
	}
	static heldUp(hand, roll = 0) {
		return Sign.simple({
			position: HELD_UP,
			pointer: new Vector3(0, -1, 0.1),
			roll, hand
		});
	}
	static arc(start, end, away, size) {
		const frameArc = (start, end, away, size) => arc(
			start.position, end.position, away, size,
			({ t }) => lerpPoses(start, end, t)
		);

		return new Sign(
			frameArc(start.leftFrames.at(-1), end.leftFrames[0], away, size),
			frameArc(start.rightFrames.at(-1), end.rightFrames[0], away, size)
		).of(start, end);
	}
	static asFrame(frame) {
		return frame instanceof Vector3 ? {
			position: frame
		} : frame;
	}
	static asFrames(frames) {
		return frames.map(Sign.asFrame);
	}
	static createTiming(...durations) {
		return (...frames) => {
			frames = Sign.asFrames(frames);
			return frames.map((frame, i) => ({
				...frame,
				in: i ? durations[i] / 2 : durations[i],
				out: i === frames.length - 1 ? durations.at(-1) : durations[i + 1] / 2
			}));
		};
	}
	static createFnTiming(fn) {
		return (...frames) => Sign.createTiming(...fn(frames.length))(...frames);
	}
	static createArcTiming(start, middle, end) {
		return (...frames) => {
			const middleFrames = frames.slice(1);
			const dt = middle / middleFrames.length;
			return Sign.createTiming(start, ...middleFrames.fill(dt), end)(...frames);
		};
	}
	static untimed(...frames) {
		return Sign.asFrames(frames);
	}
	static evenTiming(...frames) {
		const dt = 1 / (frames.length + 1);
		return Sign.createTiming(dt, ...frames.map(() => dt))(...frames);
	}
}

const createDependencyAccessor = (record, graph) => {
	return new Proxy(record, {
		get(signs, key) {
			const value = signs[key];
			addEdge(dependencies, graph, value);
			return value;
		}
	});
};
class Duality {
	static dualities = [];
	constructor() {
		this.graph = new Map();
	}
	versions(node) {
		const a = this.primary(node);
		const b = this.secondary(node);
		return b ? [a, b] : [a];
	}
	hasDual(node) {
		const dual = this.dual(node);
		return dual && dual !== node;
	}
	dual(node) {
		for (const [a, [b]] of this.graph) {
			if (node === a) return b;
			if (node === b) return a;
		}
	}
	primary(sign) {
		if (this.graph.has(sign)) return this.dual(sign);
		return sign;
	}
	secondary(sign) {
		return this.dual(this.primary(sign));
	}
	static create() {
		const duality = new Duality();
		Duality.dualities.push(duality);
		return duality;
	}
	static versions(sign) {
		return Duality.dualities.reduceRight(
			(signs, duality) => signs
				.flatMap(sign => duality.versions(sign)),
			[sign]
		);
	}
	static primary(sign) {
		return Duality.dualities.reduce(
				(sign, duality) => duality.primary(sign),
			sign
		);
	}
}
const dependencies = new Map();
const dependencyGraph = new Map();
const variantGraph = new Map();
const useGraph = new Map();
const duality = Duality.create();
const plurality = Duality.create();
const simplicity = Duality.create();
const rawSigns = { __proto__: null };
const dependencyEnforcedSigns = new Proxy(rawSigns, {
	set(signs, key, value) {
		signs[key] = value;
		for (const [graph, neighbors] of dependencies)
			for (const neighbor of neighbors)
				addEdge(graph, value, neighbor);
		dependencies.clear();
		return true;
	}
});
const signs = createDependencyAccessor(dependencyEnforcedSigns, dependencyGraph);
const use = createDependencyAccessor(signs, useGraph);
const dual = createDependencyAccessor(use, duality.graph);
const plural = createDependencyAccessor(use, plurality.graph);
const simple = createDependencyAccessor(use, simplicity.graph);
const mapDuals = ([a, b], [srcA, srcB], fn, from = use) => {
	signs[a] = fn(from[srcA]);
	dual[a], signs[b] = fn(from[srcB]);
};
const addEdge = (graph, a, b) => {
	graph.getOrInsert(a, new Set()).add(b);
};
const invertGraph = graph => {
	const result = new Map();
	for (const [node, neighbors] of graph)
		for (const neighbor of neighbors)
			addEdge(result, neighbor, node);
	return result;
};
const findReachable = (graph, node) => {
	return new Set([
		node,
		...[...graph.get(node) ?? []]
			.flatMap(neighbor => [...findReachable(graph, neighbor)])
	]);
};
const getVariantSets = () => {
	const users = invertGraph(useGraph);
	const sets = new Set();
	for (const node of Object.values(signs)) {
		if (!useGraph.has(node)) {
			sets.add(findReachable(users, node));
		}
	}
	return sets;
};
const getSignName = sign => {
	for (const name in signs)
		if (signs[name] === sign) {
			let result = name
				.replace(/([a-z])([A-Z])/g, "$1 $2");
			
			if (typeof sign === "function")
				return `${result} #`;

			if (sign.flags.has(Flag.AUDIBLE))
				result += " 🔊";
			
			// if (sign.flags.has(Flag.POSITIONAL))
			// 	result += " 📍";

			return result;
		}
		
	return "unknown";
};
const getPluralName = sign => {
	let result = getSignName(sign);
	if (plurality.hasDual(sign))
		result += "*";
	return result;
};
const getDualName = sign => {
	sign = duality.primary(sign);
	const name = getPluralName(sign);
	const dual = duality.dual(sign);
	if (dual) return `${name} / ${getPluralName(dual)}`;
	return name;
};

const GESTURE_TIMING = Sign.createTiming(0.3, 0.7);

const GROW_TIMING = Sign.createTiming(0.1, 0.6, 0.3);
const SETTLE_TIMING = Sign.createTiming(0.2, 0.3, 0.5);
const FOLLOW_THROUGH_TIMING = Sign.createTiming(0.3, 0.3, 0.4);

const SWING_TIMING = Sign.createArcTiming(0.3, 0.2, 0.5);
const SWEEP_TIMING = Sign.createArcTiming(0.3, 0.4, 0.3);
const SOLID_SWEEP_TIMING = Sign.createArcTiming(0.2, 0.3, 0.5);
const PUSHED_TIMING = Sign.createArcTiming(0.1, 0.4, 0.5);

const TOSS_TIMING = Sign.createTiming(0.05, 0.2, 0.2, 0.05);
const BOUNCE_TIMING = Sign.createTiming(0.15, 0.15, 0.4, 0.3);
const DOUBLE_STRIKE_TIMING = Sign.createTiming(0.2, 0.2, 0.2, 0.4);
const GLANCE_TIMING = Sign.createTiming(0.15, 0.15, 0.2, 0.5);

const TAP_TIMING = Sign.createTiming(0.2, 0.1, 0.09, 0.07, 0.06, 0.05, 0.3);

const REST_SIGN = Sign.keyframed(
	{}, Sign.createTiming(0.5, 0.5)(DEFAULT_POSE)
);

signs.Same = Sign.simple({
	position: SMALL_CIRCLE.at(0.2),
	pointer: new Vector3(-0.2, 0, 1),
	roll: Math.PI,
	toElbow: FROM_FRONT
}).both.withTiming(GESTURE_TIMING);

signs.Other = use.Same
	.withDistance(HAND_LENGTH)
	.Then.is.further(HAND_LENGTH * 1.5)
	.withTiming(GROW_TIMING);

signs.The = signs.Same.right
	.After(sign => sign
		.turnOver
		.withHandShape(HandPosition.CUP)
	);

signs.No = signs.The
	.start
	.withTiming(GESTURE_TIMING)
	.at(SMALL_CIRCLE.at(0.5));

signs.Yes = dual.No.turn.withHandShape(HandPosition.FLAT);

signs.May = use.Yes
	.roll(-0.5)
	.Then.is.roll(1)
	.repeat(2)
	.for(1);

signs.Big = signs.Same.unturn
	.Then.is.further(ARM_LENGTH)
	.withTiming(GROW_TIMING);

signs.Small = dual.Big.backward;

mapDuals(["Long", "Short"], ["Big", "Small"], sign => sign
	.withHandShape(HandPosition.PINCH)
	.roll(-1.3)
	.pitch(-1.5)
	.roll(0.3)
);

signs.More = signs.Big
	.spun(Math.PI / 2)
	.Start.is.withDistance(PALM_HEIGHT)
	.Left.is.yaw(-0.5, false)
	.Right.is.yaw(0.5, false)
	.End(sign => sign
		.withDistance(ARM_LENGTH)
		.raise(HAND_LENGTH)
	);

signs.Less = dual.More.backward;

{ // dusting signs
	const dust = signs.More
		.left.end
		.lower(HAND_LENGTH)
		.thumbward(HAND_LENGTH)
		.away(HAND_LENGTH);
	
	signs.Total = dust
		.across
		.withHandShape(HandPosition.CLAW)
		.roll(0.3)
		.ArcTo(Vector3.up, 1)(sign => sign
			.across
			.yaw(-0.7)
			.roll(-0.6)
		)
		.withTiming(SWEEP_TIMING);

	signs.Enough = dust
		.start
		.After.is.across
		.End.is.yaw(-0.5)
		.return
		.withTiming(GLANCE_TIMING);
}

mapDuals(["Most", "Least"], ["More", "Less"], sign => sign
	.End.is.withHandShape(HandPosition.CLAP)
	.withTiming(SWING_TIMING)
	.audible
);

signs.Amount = signs.More
	.spun(-Math.PI / 4)
	.withHandShape(HandPosition.CLAW);

signs.Love = Sign.simple({
	pointer: new Vector3(-0.5, -0.5, 0),
	roll: Math.PI / 2
})
	.onChest(-0.5, -0.6, 0.4)
	.After.is.away(PALM_HEIGHT)
	.withTiming(SETTLE_TIMING);

signs.Have = signs.Love.both
	.withDistance(0)
	.Right.is.away(PALM_THICKNESS);
	
signs.Keep = use.Have
	.Start.is.away(HAND_LENGTH * 2)
	.yaw(0.5);

signs.Feel = use.Love
	.Then.as(Sign.simple({
		pointer: new Vector3(-1, -0.3, 0),
		roll: Math.PI / 2
	}).onChest(0.7, 0.4, 0.4))
	.withTiming(DOUBLE_STRIKE_TIMING);

signs.Sense = use.Feel.withHandShape(HandPosition.CLAW);

signs.Like = use.Small.start
	.Then.as(Sign.of(
		signs.Feel.end.swap.across
			.away(KNUCKLE_WIDTH * 2)
			.move(Vector3.x(PALM_HEIGHT))
			.lower(KNUCKLE_WIDTH * 2),
		use.Love.end
	))
	.withTiming(SETTLE_TIMING);

signs.Full = signs.Feel.end
	.All(sign => sign.at(sign.both.center));

signs.Do = Sign.heldUp(HandPosition.CUP, 1.4)
	.onHead(new Vector3(1, 0.7, 1), 2)
	.pitch(-0.8, false)
	.both;

signs.Not = signs.Same
	.turnOver
	.withHandShape(HandPosition.FIST)
	.with({ pointer: new Vector3(-1, -1, 0.2) })
	.outward(FORE_ARM_LENGTH + KNUCKLE_WIDTH * 3)
	.Left.is.away(-FORE_ARM_WIDTH);

signs.Need = Sign.keyframed(
	{ hand: HandPosition.CUP },
	[{
		position: REST_ELBOW,
		pointer: new Vector3(1, 0, 0.2),
	}],
	[{
		position: NECK.minus(Vector3.y(UPPER_ARM_LENGTH)),
		pointer: new Vector3(1, -0.5, 0.2)
	}],
	true
)
	.turnOver
	.outward(HAND_LENGTH)
	.withTiming(GESTURE_TIMING);

use.Need, signs.Want = Sign.heldUp(HandPosition.CURVE, Math.PI / 2);

signs.Just = signs.Want.both
	.withDistance(PALM_HEIGHT)
	.at(FRONT)
	.raise(HAND_LENGTH);
simple.Just, signs.SimpleJust = Sign.heldUp(HandPosition.CIRCLE, Math.PI / 2);
signs.Close = Sign.heldUp(HandPosition.PINCH, 1.4)
	.pitch(-0.4)
	.yaw(0.2);
signs.Far = dual.Close.withHandShape(HandPosition.UNPINCH)
	.roll(-0.5);
signs.One = Sign.heldUp(HandPosition.NUMBER_1);
signs.To = Sign.heldUp(HandPosition.NUMBER_2);
signs.For = Sign.heldUp(HandPosition.NUMBER_4);
signs.Even = Sign.composite(
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.NUMBER_2, Math.PI),
	Sign.heldUp(HandPosition.NUMBER_4, Math.PI)
).both;
use.Even, signs.Odd = Sign.composite(
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.NUMBER_1, Math.PI),
	Sign.heldUp(HandPosition.NUMBER_3, Math.PI),
	Sign.heldUp(HandPosition.NUMBER_5, Math.PI)
).both;

signs.It = Sign.heldUp(HandPosition.CROSSED);
signs.SimpleBe = Sign.heldUp(HandPosition.FLAT, Math.PI / 2);
signs.Be = Sign.of(
	Sign.heldUp(HandPosition.TIGHT_CURVE, Math.PI / 2).swap,
	signs.SimpleBe
)
	.withDistance(KNUCKLE_WIDTH * 4)
	.away(HAND_LENGTH)
	.Left.is.lower(KNUCKLE_WIDTH)
	.lower(HAND_LENGTH);

simple.Be, signs.SimpleBe = signs.SimpleBe
	.withHandShape(HandPosition.BOARD);

signs.Back = Sign.simple({
	pointer: new Vector3(-0.5, -1, 0.6),
	roll: 0.7,
	hand: HandPosition.THUMBS_UP
})
	.onChest(-0.8, -1.4, 20)
	.Then(sign => sign
		.thumbward(PALM_HEIGHT)
		.yaw(-1)
	)
	.withTiming(GROW_TIMING);

signs.Say = Sign.heldUp(HandPosition.FLAT, Math.PI)
	.onHead(new Vector3(0.8, 0.9, 0.8), 2)
	.ArcTo(Vector3.forward, 1.4).as(signs.Yes.turn.yaw(-0.2))
	.withTiming(SOLID_SWEEP_TIMING);

signs.Tell = use.Say
	.start
	.Then(sign => sign
		.away(UPPER_ARM_LENGTH)
		.pitch(-0.4)
	)
	.withTiming(FOLLOW_THROUGH_TIMING);

signs.Ask = use.Say
	.start
	.Then(sign => sign
		.away(HAND_LENGTH)
		.raise(UPPER_ARM_LENGTH)
		.thumbward(PALM_HEIGHT)
	)
	.Start(sign => sign
		.pitch(0.7)
		.roll(-0.4)
	)
	.withTiming(FOLLOW_THROUGH_TIMING);

signs.Wish = use.Love
	.Then.as(signs.Ask.end)
	.withTiming(GLANCE_TIMING);

signs.I = Sign.simple({
	position: SMALL_CIRCLE.at(0),
	pointer: new Vector3(-1, -1, 0.5),
	roll: 1,
	hand: HandPosition.THUMBS_UP
})
	.raise(PALM_HEIGHT)
	.away(-PALM_HEIGHT)
	.withTiming(GESTURE_TIMING);

dual.I, signs.You = Sign.simple({
	position: SHOULDER,
	pointer: new Vector3(-0.2, 0.1, 1),
	hand: HandPosition.NUMBER_1
})
	.outward(FORE_ARM_LENGTH)
	.withTiming(GESTURE_TIMING),

signs.We = Sign.composite(
	use.You,
	use.I,
	use.You
);

signs.Possessive = signs.I
	.withHandShape(HandPosition.FIST)
	.away(-PALM_WIDTH)
	.roll(-0.5)
	.yaw(-0.1)
	.raise(PALM_HEIGHT)
	.After.is.thumbward(-PALM_HEIGHT)
	.withTiming(SWING_TIMING)
	.audible;

signs.Possessed = use.Possessive
	.Then.is.withHandShape(HandPosition.NUMBER_1);

{ // [Know] signs
	const knowDir = new Vector3(0.4, -0.6, 0.4);

	signs.Think = Sign.simple({
		hand: HandPosition.WEAK_POINT,
		pointer: new Vector3(-1, -0.5, -0.3),
		toElbow: bent(-1)
	})
		.onHead(new Vector3(0.4, -0.3, 0.2), 1.65)
		.After.is.pitch(-0.3)
		.withTiming(SWING_TIMING);

	signs.Autism = use.Think.both;

	signs.Know = use.Think
		.end
		.withHandShape(HandPosition.CUP)
		.pitch(-0.5)
		.palmward(KNUCKLE_WIDTH * 7)
		.outward(KNUCKLE_WIDTH * 2)
		.After.is.palmward(-PALM_HEIGHT)
		.withTiming(SETTLE_TIMING);

	signs.Mind = use.Know.both;

	signs.Forget = use.Know.Then(sign => sign
		.withHandShape(HandPosition.FLAT)
		.onHead(knowDir, 3)
	).withTiming(GLANCE_TIMING);

	signs.Believe = use.Know.start
		.ArcTo(Vector3.forward, 1.4).as(use.Love.end)
		.withTiming(SOLID_SWEEP_TIMING);

	signs.Hard = signs.Know
		.end
		.withHandShape(HandPosition.FIST)
		.palmward(-PALM_HEIGHT)
		.pitch(-0.4)
		.Then.is.pitch(0.8)
		.withTiming(SWING_TIMING);

	signs.Easy = use.Hard
		.End(sign => sign
			.withHandShape(HandPosition.NUMBER_5)
			.palmward(KNUCKLE_WIDTH * 2)
		);
}

signs.Very = Sign.simple({
	position: FRONT,
	pointer: new Vector3(0.7, -1, 0.1)
})
	.turnOver.both
	.raise(HAND_LENGTH)
	.outward(PALM_HEIGHT)
	.withTiming(GESTURE_TIMING);

{ // [This] signs
	const toss = ({ normalized: dir }, roll, rest) => {
		return Sign.keyframed(
			{ hand: HandPosition.NUMBER_1 },
			[
				{ ...rest, roll },
				{
					pointer: dir,
					ease: overshoot,
					position: rest.position
						.plus(dir.times(FORE_ARM_LENGTH + PALM_HEIGHT))
						.plus(Vector3.y(FORE_ARM_LENGTH - HAND_LENGTH * 0.75)),
					roll
				}
			]
		).withTiming(SWING_TIMING);
	};

	signs.This = Sign.heldUp(HandPosition.NUMBER_1, Math.PI / 2)
		.away(PALM_HEIGHT)
		.Then(sign => sign
			.yaw(-0.8)
			.at(signs.Back.swap.end.center)
		)
		.End.is.with({ ease: overshoot })
		.withTiming(SWING_TIMING);
	
	signs.That = dual.This
		.spun(Math.PI, signs.This.start)
		.turnOver;
	
	mapDuals(
		["These", "Those"], ["This", "That"],
		sign => sign
			.unturn
			.withHandShape(HandPosition.NUMBER_2),
		plural
	);

	const DOWN = {
		roll: -1,
		pointer: new Vector3(0.2, 0, 1),
		position: BIG_CIRCLE.at(0.6)
	};
	signs.Here = signs.No
		.withHandShape(HandPosition.NUMBER_1)
		.pitch(1.4);

	use.Here, signs.There = toss(new Vector3(0.1, 1, 0.7), 0, DOWN);
	signs.PluralThere = plural.There.withHandShape(HandPosition.NUMBER_2);
}

signs.Let = signs.More
	.start
	.Right.is.turnOver
	.yaw(-0.8, false)
	.Left.is.roll(-0.3)
	.further(PALM_WIDTH)
	.raise(PALM_HEIGHT)
	.withTiming(GESTURE_TIMING);

signs.And = signs.Very
	.pitch(1.2, false);

signs.Or = Sign.simple({
	hand: HandPosition.FIST,
	roll: Math.PI * 0.55,
	ease: Interpolation.LINEAR
})
	.both
	.Right.is.lower(PALM_WIDTH)
	.at(SMALL_CIRCLE.at(0.4))
	.with(
		{ pointer: new Vector3(-1, -0.3, 0.5) },
		{ pointer: new Vector3(-1, 0.3, 1) }
	)
	.Then.is.along(new Vector3(0.5, 2, -2), HAND_LENGTH * 1.5)
	.withTiming(FOLLOW_THROUGH_TIMING);

signs.Thing = Sign.simple({
	position: FRONT,
	hand: HandPosition.SMALL_CUP,
	pointer: new Vector3(-1, 0, 1),
	toElbow: bent(0.3)
})
	.both
	.Right.is.turnOver
	.pitch(-0.3)
	.outward(KNUCKLE_WIDTH)
	.withTiming(GESTURE_TIMING);

signs.Many = signs.Thing
	.Left.is.turnOver
	.withHandShape(HandPosition.FIST)
	.closer(PALM_WIDTH / 2)
	.Then(sign => sign.both.withHandShape(HandPosition.NUMBER_5))
	.Right.is.raise(KNUCKLE_WIDTH)
	.roll(0.3)
	.Left.Start(sign => sign
		.unturn
		.withHandShape(HandPosition.CUP)
		.pitch(-0.4)
	)
	.withTiming(SWING_TIMING);

signs.Much = use.Many
	.end
	.withHandShape(HandPosition.CUP)
	.withTiming(GESTURE_TIMING);
	
signs.Some = dual.Much
	.upsideDown
	.outward(KNUCKLE_WIDTH)
	.spun(Vector3.x(-0.6));

signs.Few = dual.Many
	.upsideDown
	.spun(Vector3.x(-0.6));

signs.Hope = signs.Thing
	.withHandShape(HandPosition.FIST)
	.Then.as(signs.No
		.both
		.roll(2.5)
		.withHandShape(HandPosition.NUMBER_5)
	)
	.withTiming(SWING_TIMING);

signs.Consider = signs.Hope.end.away(-HAND_LENGTH).pitch(-1);

signs.Who = Sign.simple({
	hand: HandPosition.NUMBER_5,
	pointer: new Vector3(0, -1, 0.2),
	roll: Math.PI,
	toElbow: bent(0.4)
})
	.onHead(new Vector3(0, 0.3, 1), 1.2)
	.withTiming(GESTURE_TIMING);

use.One, signs.Subject = use.Who.withHandShape(HandPosition.NUMBER_1);
signs.Subjects = plural.Subject.withHandShape(HandPosition.NUMBER_2);

signs.Which = signs.Subject
	.lower(PALM_HEIGHT + KNUCKLE_WIDTH * 2)
	.pitch(0.2)
	.Then.is.pitch(0.2)
	.repeat(2)
	.withTiming(Sign.evenTiming);

signs.A = signs.Who
	.turnOver
	.withHandShape(HandPosition.FIST)
	.yaw(-Math.PI / 4, false);

signs.Why = Sign.simple({
	pointer: new Vector3(0.3, -1, 0.2),
	roll: Math.PI
})
	.onChest(1, -1, -4)
	.both
	.outward(ARM_LENGTH * 1.1)
	.withTiming(GESTURE_TIMING);


signs.What = signs.Same
	.unturn
	.yaw(-Math.PI / 2)
	.roll(-0.5)
	.pitch(-0.6)
	.raise(HAND_LENGTH)
	.withDistance(SHOULDER_WIDTH + HAND_LENGTH);

signs.Wonder = use.What
	.roll(0.5)
	.yaw(0.4)
	.withDistance(HAND_LENGTH + PALM_HEIGHT)
	.onHead(new Vector3(0, -1, 0.4), 1.4)
	.with({ toElbow: bent(2, 0.3) });

signs.Where = signs.Let.right
	.withHandShape(HandPosition.TUCKED_THUMB)
	.onHead(new Vector3(0, -0.3, 1), 1.25)
	.yaw(-0.2, false);

signs.Of = signs.Or.start.at(FRONT)
	.Left.is.turnOver
	.swap
	.Then(sign => sign
		.further(SHOULDER_WIDTH)
		.wider(SHOULDER_WIDTH)
		.yaw(0.5)
		.Right(sign => sign
			.pitch(1)
			.roll(0.5)
		)
	)
	.withTiming(SWING_TIMING);

signs.From = dual.Of.backward.audible;

signs.Take = Sign.simple({
	position: BIG_CIRCLE.at(0.8),
	pointer: new Vector3(0.1, -0.3, 1),
	toElbow: bent(0.2, 0.4),
	hand: HandPosition.CLAW
})
	.swap
	.Then(sign => sign
		.away(-HAND_LENGTH * 1.5)
		.yaw(-0.4, false)
	)
	.withTiming(GROW_TIMING);

signs.Get = use.Take.turnOver.withHandShape(HandPosition.CUP);
signs.Give = dual.Get.backward;
signs.Put = dual.Take
	.backward
	.arc(Vector3.up, 2)
	.withTiming(SOLID_SWEEP_TIMING);
signs.Learn = Sign.of(use.Get, use.Know).withTiming(GROW_TIMING);
signs.Teach = dual.Learn.Left.is.backward;

signs.Adverbify = Sign.keyframed(
	{
		pointer: new Vector3(-1, 0, 0.7),
		roll: 0.5,
		toElbow: bent(-0.2)
	},
	Sign.untimed(SMALL_CIRCLE.at(1)),
	Sign.untimed(SMALL_CIRCLE.at(0))
)
	.Then.is.swap
	.Then.is.swap
	.spun(-0.5, SMALL_CIRCLE.position, "x")
	.withTiming(DOUBLE_STRIKE_TIMING)
	.audible;

signs.All = Sign.keyframed(
	{
		pointer: new Vector3(-0.5, -0.1, 1),
		roll: Math.PI
	},
	arc(SMALL_CIRCLE.at(0.9), SMALL_CIRCLE.at(0.1), Vector3.right, Math.PI * 0.9, ({ t }) => ({
		toElbow: bent(t * 0.4, -t * 0.2)
	}))
).both.withTiming(SWEEP_TIMING);

use.All, signs.Every = Sign.simple(arc(
	BIG_CIRCLE.at(-0.5), BIG_CIRCLE.at(0.45), Vector3.forward, Math.PI * 0.6, ({ t, position }) => ({
		roll: Math.PI,
		pointer: position.minus(SHOULDER_CIRCLE.position),
		toElbow: bent(0, -0.6 * t),
		hand: lerp(HandPosition.FLAT, HandPosition.CUP, t)
	})
)).withTiming(SOLID_SWEEP_TIMING);

{ // [Any] signs
	const pointTo = location => Sign.simple(arc(
		HELD_UP, location, Vector3.up, 1,
		({ out }) => ({
			hand: HandPosition.NUMBER_1,
			pointer: out
		})
	)).inward(PALM_HEIGHT).withTiming(Sign.createArcTiming(0.3, 0.2, 0.1));

	signs.All, signs.Any = Sign.composite(
		pointTo(BIG_CIRCLE.at(0.8)).swap,
		pointTo(BIG_CIRCLE.at(0.8)),
		pointTo(BIG_CIRCLE.at(1.05)).swap
	);

	use.Any, signs.Each = Sign.composite(
		pointTo(SHOULDER_CIRCLE.at(0.85)),
		pointTo(SHOULDER_CIRCLE.at(1.05)),
		pointTo(SHOULDER_CIRCLE.at(1.25))
	).swap;
}

signs.Can = Sign.of(
	Sign.simple({
		hand: HandPosition.CURVE,
		pointer: new Vector3(-0.7, 0.2, 1),
		position: FRONT,
		toElbow: bent(-0.5, 0.4)
	}).swap.raise(PALM_HEIGHT),
	Sign.simple({
		hand: HandPosition.FIST,
		pointer: new Vector3(-1, 0, 0.7),
		position: FRONT,
		roll: Math.PI / 2
	})
).Then.Left.is.pitch(-1.3);

signs.Able = use.Can
	.Right(sign => sign
		.outward(HAND_LENGTH)
		.roll(-0.7)
	)
	.Left.is.lower(KNUCKLE_WIDTH * 2)
	.move(Vector3.x(HAND_LENGTH))
	.spun(Vector3.y(0.3))
	.away(PALM_HEIGHT);

signs.Object = use.Able
	.Right.is.start
	.Left.End.is.pitch(0.5)
	.All(sign => sign.Then.as(use.Thing.at(sign.center)))
	.withTiming(SWING_TIMING)
	.for(1.5);

{ // [Cause] signs
	signs.Cause = signs.Same
		.with({ toElbow: bent(1, -1) })
		.unturn
		.yaw(-1.5)
		.closer(HAND_LENGTH)
		.raise(PALM_HEIGHT)
		.Then.Left.is.pitch(0.4)
		.Then.Right.is.pitch(-0.4)
		.withTiming(BOUNCE_TIMING);

	signs.Then = use.Cause
		.swap
		.Left(sign => sign
			.head
			.raise(PALM_HEIGHT)
			.Then(sign => sign
				.yaw(1.5)
				.raise(PALM_HEIGHT / 2)
			)
		)
		.further(KNUCKLE_WIDTH)
		.withTiming(DOUBLE_STRIKE_TIMING);

	use.A, signs.Than = use.Then
		.Left.End(sign => sign
			.unturn
			.withHandShape(HandPosition.FIST)
			.thumbward(-KNUCKLE_WIDTH * 2)
		);

	signs.Because = use.Cause
		.raise(HAND_LENGTH)
		.Right(sign => sign
			.head
			.withTiming(SWING_TIMING)
			.End(sign => sign
				.ArcTo(Vector3.right, Math.PI)(sign => sign
					.at(FRONT)
					.yaw(1.2, false)
				)
				.withTiming(PUSHED_TIMING)
				.tail
			)
		);

	signs.Reason = dual.Because
		.upsideDownMotion.swap
		.yaw(1)
		.Start.is.further(KNUCKLE_WIDTH * 3)
		.Left(sign => sign
			.outward(PALM_HEIGHT)
			.line
			.End.is.yaw(-1.8, false)
			.arc(Vector3.right, Math.PI)
		)
		.withTimingOf(signs.Because.swap);
}

{ // [Time] signs
	signs.Now = signs.Thing
		.withHandShape(HandPosition.FLAT)
		.Left(sign => sign
			.turn
			.yaw(0.3, false)
			.lower(KNUCKLE_WIDTH * 1.5)
			.After.is.raise(HAND_LENGTH)
		)
		.withTiming(SWING_TIMING);

	const time = t => Vector3.lerp(use.Now.left.end.center, REST_ELBOW, -t);

	signs.Before = use.Now
		.Left.is.withFrames([
			time(0.3),
			time(-1)
		]);
		
	signs.After = dual.Before
		.Left.is.withFrames([
			time(-0.3),
			time(1)
		]);

	mapDuals(["Next", "Previous"], ["After", "Before"], sign => {
		use.One;
		return sign.Left.is.withHandShape(HandPosition.NUMBER_1)
	});

	mapDuals(["New", "Old"], ["After", "Before"], sign => sign
		.unturn
		.spun(0.6, sign.right)
		.Right.is.withHandShape(HandPosition.FIST)
		.Left(sign => sign
			.End.is.withHandShape(HandPosition.NUMBER_5)
			.raise(KNUCKLE_WIDTH)
		)
	);

	signs.Fast = signs.New
		.Right(sign => sign
			.withHandShape(HandPosition.FLAT)
			.roll(1.2)
			.yaw(-0.7, false)
			.pitch(0.2)
		)
		.Left.is.spun(Vector3.y(-1.1), signs.New.right)
		.away(PALM_HEIGHT);

	signs.Slow = dual.Fast.backward;

	signs.Time = use.Now
		.end
		.Left(sign => sign
			.After.is.inward(PALM_HEIGHT)
			.End.is.outward(PALM_HEIGHT)
		)
		.return
		.withTiming(Sign.evenTiming)

	signs.Yet = signs.Now
		.spun(-Math.PI / 2, signs.Now.right.end, "pointer")
		.away(HAND_LENGTH)
		.Left(sign => sign
			.yaw(Math.PI / 2)
			.inward(HAND_LENGTH - KNUCKLE_WIDTH)
			.thumbward(PALM_WIDTH)
		);

	signs.Still = use.Yet
		.Left(sign => sign
			.thumbward(PALM_WIDTH)
			.End.is.outward(HAND_LENGTH * 2)
		)
		.Right.is.withHandShape(HandPosition.TUCKED_THUMB)

	signs.Until = use.Yet
		.end
		.Left(sign => sign
			.outward(PALM_HEIGHT)
			.raise(PALM_WIDTH)
			.unturn
			.thumbward(-KNUCKLE_WIDTH * 1.5)
		)
		.After.Left.is.thumbward(-HAND_LENGTH)
		.Right.is.withHandShape(HandPosition.MITTEN)
		.withTiming(SWING_TIMING);

	signs.Ready = use.Until
		.Right.is.withHandShape(HandPosition.TUCKED_THUMB)
		.Left.End.is.thumbward(PALM_HEIGHT)
		.Then.Left.is.thumbward(-HAND_LENGTH)
		.withTiming(DOUBLE_STRIKE_TIMING);

	signs.Ever = use.Now
		.end
		.Left(sign => sign
			.roll(1.8)
			.yaw(-0.4)
		)
		.Then.Left.is.thumbward(HAND_LENGTH)
		.withTiming(SWING_TIMING);

	signs.When = signs.Same
		.start
		.raise(HAND_LENGTH)
		.Then.as(
			use.Now
				.end
				.Left.is.turn
				.raise(HAND_LENGTH)
		)
		.lower(HAND_LENGTH)
		.Then.as(
			use.What
				.pitch(-0.5)
				.yaw(2)
				.lower(PALM_HEIGHT)
				.away(PALM_HEIGHT)
		)
		.withTiming(Sign.createTiming(0.3, 0.1, 0.15, 0.45));
}

signs.Tense = signs.Small.end
	.with({ pointer: Vector3.forward })
	.yaw(-Math.PI / 4)
	.Then(sign => sign
		.withHandShape(HandPosition.BOARD)
		.withDistance(PALM_THICKNESS)
	)
	.withTiming(SWING_TIMING)
	.audible;

signs.With = signs.Same
	.unturn
	.withHandShape(HandPosition.FIST)
	.Then(sign => sign
		.closer(PALM_HEIGHT)
		.away(HAND_LENGTH)
	)
	.withTiming(GROW_TIMING);

signs.By = use.With
	.end
	.withHandShape(HandPosition.FLAT)
	.roll(0.3)
	.After(sign => sign.unturn.further(HAND_LENGTH))
	.withTiming(SWING_TIMING);

signs.Go = signs.With
	.left.start
	.inward(HAND_LENGTH)
	.palmward(-PALM_HEIGHT)
	.ArcTo(Vector3.down, 1)(sign => sign
		.inward(HAND_LENGTH)
	)
	.End.ArcTo(Vector3.down, 1.5)(sign => sign
		.withHandShape(HandPosition.NUMBER_5)
		.outward(UPPER_ARM_LENGTH)
	)
	.withTiming(SOLID_SWEEP_TIMING);

signs.Come = dual.Go.backward;

signs.Make = signs.With
	.Left.is.start
	.Right.is.end
	.closer(PALM_HEIGHT)
	.After.Left(sign => sign
		.Swap.is.at(HELD_UP)
		.yaw(-0.4)
	)
	.withTiming(SWING_TIMING);

signs.Help = use.Make
	.Left(sign => sign
		.withHandShape(HandPosition.NUMBER_2)
		.roll(-1.4)
		.yaw(-0.3)
		.End(sign => sign
			.outward(PALM_HEIGHT)
			.palmward(-KNUCKLE_WIDTH)
		)
	);

signs.Fail = use.Make
	.End.is.withDistance(PALM_HEIGHT)
	.Then.as(signs.Hope.end)
	.withTiming(GLANCE_TIMING)
	.audible;

signs.Miss = use.Make
	.Left.End(sign => sign
		.turn
		.thumbward(-HAND_LENGTH * 1.5)
		.away(PALM_HEIGHT)
	);

signs.Design = use.Make
	.Right.End.as(use.Think.end);

signs.Negation = signs.By
	.end
	.at(FRONT)
	.withDistance(KNUCKLE_WIDTH)
	.roll(-0.4)
	.Right.is.yaw(0.1)
	.After.as(signs.With.start)
	.withHandShape(HandPosition.NUMBER_5)
	.Then.is.withHandShape(HandPosition.INTERLEAVE)
	.withTiming(SWING_TIMING);

signs.ReverseRoles = signs.More
	.start
	.withDistance(HAND_LENGTH)
	.ArcTo(Vector3.right, 3).is.swap
	.withTiming(SWEEP_TIMING);

signs.Should = Sign.simple({
	pointer: new Vector3(-1, -1, -0.3),
	hand: HandPosition.CUP
})
	.turn
	.onChest(-1, -1, 0)
	.inward(KNUCKLE_WIDTH)
	.withTiming(GESTURE_TIMING);

signs.Would = signs.Not
	.right
	.withHandShape(HandPosition.FIST)
	.inward(KNUCKLE_WIDTH * 3)
	.away(-HAND_LENGTH)
	.Then.is.pitch(0.4)
	.withTiming(SWING_TIMING);

signs.At = signs.Thing
	.Right.is.withHandShape(HandPosition.FLAT)
	.Left(sign => sign
		.withHandShape(HandPosition.NUMBER_1)
		.pitch(Math.PI / 2)
		.raise(PALM_HEIGHT + KNUCKLE_WIDTH * 3)
		.palmward(-KNUCKLE_WIDTH * 2)
	);

signs.Up = Sign.heldUp(HandPosition.DOUBLE_POINT)
	.away(HAND_LENGTH);

signs.Right = use.Up
	.at(FRONT)
	.raise(HAND_LENGTH)
	.turnOver
	.yaw(Math.PI / 2);

signs.Left = dual.Right.swap;

signs.Down = dual.Up
	.swap.upsideDown.turnOver
	.lower(HAND_LENGTH * 2);

signs.True = signs.Up
	.turn
	.at(FRONT)
	.raise(HAND_LENGTH)
	.withHandShape(HandPosition.FLAT)
	.both
	.Left.is.pitch(Math.PI / 2, false)
	.Right.is.lower(PALM_HEIGHT);

dual.True, signs.False = signs.True
	.right
	.withHandShape(HandPosition.F);

signs.Real = signs.With
	.unturn
	.away(PALM_HEIGHT)
	.Right.is.start
	.Left.ArcTo(Vector3.backward, 1.8 * Math.PI).is.lower(PALM_HEIGHT)
	.withTiming(Sign.evenTiming);

signs.So = signs.With
	.end
	.withHandShape(HandPosition.CONE)
	.further(HAND_LENGTH)
	.Left(sign => sign
		.pitch(0.7)
		.roll(-0.5)
		.ArcFrom(Vector3.right, 1.5)(sign => sign
			.inward(PALM_HEIGHT)
			.raise(PALM_HEIGHT)
			.unturn
		)
	)
	.Right(sign => sign
		.roll(-0.9)
		.raise(PALM_HEIGHT)
	)
	.All(sign => sign
		.Left.End.ArcTo(Vector3.down, 1).as(
			sign.right.across.swap.turn
		)
	)
	.Right.is.move(Vector3.x(-PALM_HEIGHT))
	.Right.Then.is.move(Vector3.x(-PALM_HEIGHT))
	.withTiming(SWEEP_TIMING);

signs.Place = Sign.simple({
	position: NEAR_CIRCLE.at(-0.6),
	pointer: new Vector3(-0.3, 0.5, 1)
})
	.lower(TORSO_HEIGHT / 2)
	.outward(PALM_HEIGHT)
	.ArcTo(Vector3.forward, 2)(sign => sign.across.yaw(0.5))
	.withTiming(SWEEP_TIMING);

signs.Happen = use.Take
	.swap.across
	.lower(PALM_HEIGHT)
	.End.is.away(-HAND_LENGTH)
	.arc(Vector3.left, 1)
	.End.ArcTo(Vector3.forward, 2).as(
		use.Place
			.end
			.raise(HAND_LENGTH)
	)
	.withHandShape(HandPosition.CLAW)
	.withTiming(SWEEP_TIMING)
	.for(0.8);
	
signs.But = signs.Place
	.start
	.raise(HAND_LENGTH)
	.withHandShape(HandPosition.CUP)
	.away(HAND_LENGTH)
	.ArcTo(Vector3.up, 2)(sign => sign.across.unturnOver)
	.withTiming(PUSHED_TIMING);

signs.Number = (n, both = false) => {
	if (n <= 5)
		return Sign.heldUp(HandPosition[`NUMBER_${n}`])
			.If(both)(sign => sign
				.both
				.Left.is.withHandShape(HandPosition.FIST)
			)
			.If(n > 2).Right.is.unturnOver

	if (n <= 10)
		return signs.Number(5)
			.Left.as(signs.Number(n - 5).swap)
			.If(n === 10).is.unturnOver;

	return signs.Number(10)
		.After.is.withHandShape(HandPosition.FIST)
		.Then.as(signs.Number(n - 10, true));
};

signs.Ordinal = n => signs.Number(n)
	.Then(sign => sign
		.lower(HAND_LENGTH)
		.with({ in: 0 })
	);

signs.Occurrences = n => signs.Number(n)
	.with({ roll: 0 })
	.Then(sign => sign
		.Left.is.yaw(0.5)
		.Right.is.yaw(-0.5)
		.with({ in: 0 })
	);

signs.Store = n => signs.Number(n)
	.swap
	.with({ roll: 0 })
	.away(HAND_LENGTH)
	.End(sign => sign
		.End.ArcTo(Vector3.up, 0.4)(sign => sign
			.pitch(0.9)
			.outward(PALM_HEIGHT)
		)
		.End.ArcTo(Vector3.forward, 1)(sign => sign
			.lower(HAND_LENGTH)
			.pitch(2)
		)
		.withTiming(SWEEP_TIMING)
	);

dual.Store, signs.Load = n => signs.Store(n).backward;

signs.TakeWord = n => signs.Small
	.Start.is.closer(HAND_LENGTH * 2)
	.Then(sign => signs.Number(n)
		.at(sign.right.center)
		.raise(PALM_HEIGHT)
		.If(n <= 5).Left.as(sign.left)
	);

signs.Guess = signs.Same
	.turnOver.across
	.Then.as(signs.No.both)
	.Right.is.lower(FORE_ARM_WIDTH)
	.Left.is.outward(KNUCKLE_WIDTH * 2)
	.withHandShape(HandPosition.FLAT)
	.withTiming(SWING_TIMING);

signs.Day = signs.Now
	.Left.is.withHandShape(HandPosition.FIST)
	.Right.is.yaw(-0.8, false)
	.at(BIG_CIRCLE.at(0.5))
	.Then.Left.ArcTo(Vector3.up, Math.PI).is.across;

signs.Night = dual.Day
	.raise(PALM_HEIGHT)
	.Left(sign => sign
		.upsideDown
		.lower(BIG_CIRCLE.radius + PALM_HEIGHT + KNUCKLE_WIDTH * 2)
	);
	
signs.Week = use.Many
	.at(use.Day.start.center)
	.Then.as(use.Day);

signs.Month = use.Many
	.at(use.Night.start.center)
	.Then.as(use.Night);

signs.Year = use.Week
	.Then.as(use.Month.swap)
	.for(2);

signs.Minute = use.Small
	.Right.End.is.across
	.PureThen.as(use.But)
	.PureThen.as(use.Day)
	.for(1.5);

signs.Second = signs.Ordinal(2);

signs.Hour = use.Day
	.Then.Right.as(
		signs.But.backward
			.withHandShape(HandPosition.FLAT)
			.withTiming(SOLID_SWEEP_TIMING)
	)
	.Right.End.is.with({ pointer: new Vector3(-1, 0, 0.2) })
	.Then.Left(sign => signs.Even.left.turnOver
		.at(sign.center)
		.lower(HAND_LENGTH)
		.Start.is.thumbward(PALM_WIDTH)
	);

signs.If = Sign.heldUp(HandPosition.FIST, 2.5)
	.After.is.away(-KNUCKLE_WIDTH * 2)
	.Then.is.palmward(KNUCKLE_WIDTH * 2)
	.Head.End(sign => sign
		.pitch(-0.4)
		.raise(KNUCKLE_WIDTH * 2)
	)
	.withTiming(TOSS_TIMING)
	.Head.is.repeat(2)
	.for(0.5);

signs.Else = use.If
	.end
	.ArcTo(Vector3.forward, 1.5)(sign => sign
		.at(BY_SIDE)
		.pitch(Math.PI, false)
		.withHandShape(HandPosition.NUMBER_5)
	)
	.withTiming(SOLID_SWEEP_TIMING);

signs.How = signs.If
	.both
	.withHandShape(HandPosition.CLAW)
	.withDistance(SHOULDER_WIDTH + HAND_LENGTH)
	.away(HAND_LENGTH);

// wrong timing
signs.Use = signs.Help
	.Left(sign => sign
		.Start(sign => sign
			.palmward(HAND_LENGTH * 2)
			.outward(PALM_HEIGHT)
		)
		.palmward(KNUCKLE_WIDTH)
		.withHandShape(HandPosition.DOUBLE_POINT)
		.yaw(-0.4)
		.End.is.thumbward(-HAND_LENGTH * 0.65)
		.withTiming(SETTLE_TIMING)
		.Then.ArcTo(Vector3.up, 2)(sign => sign
			.thumbward(HAND_LENGTH * 0.65)
			.inward(KNUCKLE_WIDTH)
		)
	)
	.Right(sign => sign
		.withHandShape(HandPosition.FLAT)
		.turn
	)
	.Then.is.all
	.for(1);

// wrong timing
signs.Good = signs.Who
	.withHandShape(HandPosition.FLAT)
	.yaw(Math.PI / 2, false)
	.lower(HAND_LENGTH)
	.ArcTo(Vector3.up, 1)(sign => sign
		.yaw(-1)
		.raise(HAND_LENGTH)
	)
	.withTiming(SWEEP_TIMING);

signs.Bad = dual.Good.backward;

signs.Better = use.More
	.Left(sign => sign
		.start
		.yaw(-0.5)
	)
	.Left.ArcTo(Vector3.up, 1).as(use.Good.end.swap)
	.withTiming(SWEEP_TIMING);

signs.Happy = signs.A
	.withHandShape(HandPosition.PINCH)
	.turnOver
	.yaw(0.3)
	.outward(KNUCKLE_WIDTH)
	.lower(KNUCKLE_WIDTH * 3)
	.Then.is.withHandShape(HandPosition.UNPINCH)
	.withTiming(SWING_TIMING);

signs.Sad = dual.Happy
	.End.is.lower(PALM_HEIGHT)
	.withTiming(GROW_TIMING);

signs.Either = use.Yes.both;
dual.Either, signs.Neither = use.No.both;

signs.Both = signs.No.both
	.withDistance(PALM_WIDTH)
	.raise(PALM_HEIGHT)
	.After.is.further(PALM_HEIGHT)
	.Then.as(signs.No.both
		.withHandShape(HandPosition.FLAT)
		.unturnOver
	)
	.withTiming(BOUNCE_TIMING);

signs.On = signs.Thing
	.Left(sign => sign
		.roll(0.2)
		.withHandShape(HandPosition.FLAT)
	)
	.Right(sign => sign
		.withHandShape(HandPosition.FIST)
		.unturn
		.yaw(-0.1)
	)
	.After.Left.is.palmward(-KNUCKLE_WIDTH * 3)
	.withTiming(SETTLE_TIMING);

signs.Off = dual.On
	.Left.is.withHandShape(HandPosition.CUP)
	.Then.Left(sign => sign
		.withHandShape(HandPosition.FLAT)
		.roll(0.5)
		.yaw(0.5)
		.palmward(-HAND_LENGTH * 2)
		.inward(PALM_HEIGHT)
	)
	.withTiming(GLANCE_TIMING);

signs.Above = use.On
	.end
	.Then.Left(sign => sign
		.raise(HAND_LENGTH)
		.pitch(0.3)
	)
	.withTiming(SETTLE_TIMING);

signs.Below = dual.Above
	.upsideDownMotion;

signs.In = signs.Help
	.Left.is.withHandShape(HandPosition.DOUBLE_POINT)
	.Right(sign => sign
		.withHandShape(HandPosition.FLAT)
		.turn
		.yaw(0.5)
		.raise(KNUCKLE_WIDTH)
		.Then.is.withHandShape(HandPosition.FIST)
	)
	.withTiming(SWING_TIMING);

signs.Out = dual.In
	.backward;

signs.Between = signs.With
	.end
	.Left(sign => sign
		.withHandShape(HandPosition.FLAT)
		.unturn
	)
	.withDistance(KNUCKLE_WIDTH * 3)
	.After.Left.is.thumbward(-HAND_LENGTH)
	.Left.is.inward(KNUCKLE_WIDTH * 2)
	.withTiming(SWING_TIMING);

signs.Over = signs.On
	.start
	.away(HAND_LENGTH)
	.Left(sign => sign
		.withHandShape(HandPosition.FLAT)
		.yaw(0.9, false)
		.pitch(-0.4, false)
		.inward(HAND_LENGTH)
		.pitch(-0.6, false)
		.End.ArcTo(Vector3.up, 1.5)(sign => sign
			.withHandShape(HandPosition.CUP)
			.pitch(0.6, false)
			.outward(HAND_LENGTH * 2)
			.lower(PALM_HEIGHT)
			.pitch(1, false)
		)
		.lower(KNUCKLE_WIDTH * 2)
	)
	.withTiming(SWEEP_TIMING);

signs.Under = dual.Over
	.Left(sign => sign
		.withHandShape(HandPosition.FLAT)
		.spun(Vector3.z(Math.PI), signs.Over.right)
		.turnOver
		.away(-PALM_HEIGHT)
	);

signs.Around = use.Over
	.Left(sign => sign
		.spun(Vector3.z(-Math.PI / 2), signs.Over.right)
		.away(-PALM_HEIGHT)
	);

signs.About = signs.With
	.away(-PALM_HEIGHT)
	.move(Vector3.x(HAND_LENGTH))
	.Left(sign => sign
		.withHandShape(HandPosition.DOUBLE_POINT)
		.start
		.unturn
		.yaw(-1)
		.pitch(0.2)
		.raise(PALM_HEIGHT)
		.ArcTo(Vector3.forward, 6.2).is.move(Vector3.x(-KNUCKLE_WIDTH))
	)
	.Right.is.end
	.withTiming(SWEEP_TIMING);

use.Over, signs.Through = signs.In
	.end
	.Left.is.withHandShape(HandPosition.FIST)
	.Right(sign => sign
		.turnOver
		.raise(KNUCKLE_WIDTH)
	)
	.After.Left.is.inward(HAND_LENGTH)
	.Left.End(sign => sign
		.withHandShape(HandPosition.FLAT)
		.outward(HAND_LENGTH)
		.turn
	)
	.Right.End(sign => sign
		.withHandShape(HandPosition.MITTEN)
		.roll(-0.8)
		.raise(PALM_WIDTH)
	)
	.withTiming(FOLLOW_THROUGH_TIMING);

{ // pronouns
	const they = Sign.heldUp(HandPosition.CUP)
		.raise(HAND_LENGTH)
		.away(PALM_HEIGHT)
		.swap
		.positional;
	const shoulder = they.lower(UPPER_ARM_LENGTH).center;
	const he = they.spun(-1.4, shoulder);
	const she = they.lower(PALM_HEIGHT).spun(1.4, shoulder);

	[signs.SingularThey, signs.He, signs.She] = (function* () {
		yield they;
		use.SingularThey, yield he;
		dual.He, yield she;
	})().map(sign => sign
		.After.is.yaw(0.4 * (sign === he ? -1 : 1))
		.End.is.withHandShape(HandPosition.FLAT)
		.withTiming(SWING_TIMING)
	);

	signs.PluralThey = use.He
		.end
		.ArcTo(Vector3.up, 3.2).as(use.She.end)
		.withHandShape(HandPosition.CUP)
		.withTiming(SWEEP_TIMING);

	[signs.Man, signs.Person, signs.Woman, signs.People] = (function* () {
		yield use.He;
		yield use.SingularThey;
		dual.Man, yield use.She;
		yield use.PluralThey;
	})().map(sign => sign
		.End.is.withHandShape(HandPosition.CLAP)
		.audible
	);
}

{ // [Way]
	const angle = 2;
	const shrink = KNUCKLE_WIDTH;
	const start = signs.With
		.start
		.left
		.pitch(-angle / 2, false)
		.away(-PALM_HEIGHT);
		
	const left = sign => sign	
		.withHandShape(HandPosition.CUP)
		.pitch(angle, false)
		.move(Vector3.x(shrink));
		
	const right = sign => sign	
		.withHandShape(HandPosition.FLAT)
		.pitch(-angle, false)
		.move(Vector3.x(-shrink));

	signs.Way = [left, right, left, right]
		.reduce(
			(sign, f) => sign.Then(
				sign => f(sign)
					.across
					.away(PALM_HEIGHT)
			),
			start
		)
		.Start(left)
		.withTiming(SWEEP_TIMING);
}

signs.Characteristic = signs.Make
	.right
	.at(FRONT)
	.both
	.Left.is.raise(PALM_WIDTH)
	.After.Left.is.raise(HAND_LENGTH)
	.withTiming(SWING_TIMING)
	.audible;

// wrong timing
signs.Choose = use.With
	.left.start
	.Then.as(signs.With.start)
	.withHandShape(HandPosition.CUP)
	.unturn
	.Then.Left.ArcTo(Vector3.up, 1)(sign => sign
		.across
		.raise(KNUCKLE_WIDTH)
	)
	.Then.is.all;
	
signs.Work = signs.No
	.both
	.Right.is.raise(PALM_HEIGHT)
	.Then.is.swap
	.withHandShape(HandPosition.CLAW)
	.repeat(3)
	.for(1);

signs.Similar = use.Same
	.Right.is.raise(PALM_HEIGHT / 2)
	.Then.is.swap
	.further(HAND_LENGTH)
	.withHandShape(HandPosition.FLAT)
	.repeat(2)
	.for(1);

// wrong timing
signs.Exact = signs.Same
	.After.is.spun(0.8)
	.After.is.swap
	.withHandShape(HandPosition.PINCH)
	.unturn
	.withDistance(HAND_LENGTH)
	.yaw(-1.3, false)
	.raise(HAND_LENGTH);

signs.Part = signs.Yes
	.both
	.withHandShape(HandPosition.NUMBER_1)
	.raise(HAND_LENGTH)
	.pitch(0.5)
	.roll(-0.5)
	.Then(sign => sign
		.away(PALM_HEIGHT)
		.withDistance(PALM_WIDTH)
	)
	.Then(sign => sign
		.away(PALM_HEIGHT)
		.withDistance(SHOULDER_WIDTH + PALM_HEIGHT)
	)
	.Left(sign => sign
		.yaw(-0.4)
		.lower(KNUCKLE_WIDTH * 2.5)
	)
	.withTiming(GLANCE_TIMING);

signs.Read = signs.Tense
	.end
	.yaw(0.6)
	.Then(sign => sign
		.withDistance(PALM_WIDTH + KNUCKLE_WIDTH)
		.turn
		.lower(PALM_WIDTH / 2)
	)
	.withTiming(GROW_TIMING);

signs.See = signs.Who
	.withHandShape(HandPosition.NUMBER_2)
	.away(PALM_HEIGHT)
	.lower(KNUCKLE_WIDTH * 3)
	.Then.is.turnOver
	.pitch(0.6)
	.withTiming(FOLLOW_THROUGH_TIMING);

signs.Sign = signs.How
	.start
	.unturn
	.withHandShape(HandPosition.NUMBER_5)
	.raise(PALM_HEIGHT)
	.Then.is.roll(0.4)
	.repeat(2)
	.for(1);

signs.Word = use.Sign
	.withHandShape(HandPosition.CUP)
	.pitch(-0.4);

signs.Degree = signs.A
	.turn
	.withHandShape(HandPosition.CIRCLE)
	.raise(KNUCKLE_WIDTH * 3)
	.away(KNUCKLE_WIDTH * 3)
	.inward(KNUCKLE_WIDTH);

signs.Look = signs.Degree
	.palmward(KNUCKLE_WIDTH * 2)
	.pitch(-0.4, false)
	.Then.is.away(HAND_LENGTH)
	.withTiming(FOLLOW_THROUGH_TIMING);

// wrong timing
signs.Leave = signs.To
	.swap
	.withHandShape(HandPosition.CLAW)
	.Then(sign => sign
		.yaw(-0.5)
		.lower(PALM_HEIGHT)
	)
	.repeat(3, sign => sign
		.lower(HAND_LENGTH)
	)
	.raise(HAND_LENGTH)
	.for(0.5);

signs.Bet = signs.Same
	.unturn
	.withHandShape(HandPosition.CURVE)
	.pitch(-0.6, false)
	.roll(-0.5)
	.Then(sign => sign
		.away(HAND_LENGTH)
		.withHandShape(HandPosition.MITTEN)
	)
	.withTiming(GROW_TIMING);

signs.Hear = signs.One
	.turn
	.pitch(1)
	.raise(KNUCKLE_WIDTH * 2)
	.positional;

signs.Listen = Sign.heldUp(HandPosition.CUP)
	.pitch(-0.3)
	.roll(0.3)
	.yaw(-0.3)
	.onHead(new Vector3(1, 0, 0), 1.5)
	.with({ toElbow: bent(0, 0.3) });

signs.House = signs.And
	.Then(sign => sign
		.pitch(-0.55, false)
		.lower(HAND_LENGTH)
		.withDistance(HAND_LENGTH)
	)
	.withTiming(SETTLE_TIMING);

signs.Nice = signs.Able
	.start
	.swap
	.withHandShape(HandPosition.FLAT)
	.Right.is.thumbward(PALM_WIDTH)
	.Left.is.roll(-0.5)
	.Then.Right.is.thumbward(-HAND_LENGTH * 2)
	.Right.Start.is.yaw(-0.5)
	.withTiming(SWING_TIMING);

signs.Mean = dual.Nice
	.Right.is.lower(PALM_WIDTH + KNUCKLE_WIDTH * 3);

signs.Kind = use.Nice
	.Right.End(sign => sign
		.raise(HAND_LENGTH)
		.inward(PALM_HEIGHT)
	)
	.arc(Vector3.down, 1.8);

signs.Quote = Sign.heldUp(HandPosition.QUOTE, 0.5)
	.Then.is.withHandShape(HandPosition.FIST)
	.return
	.yaw(0.2)
	.withTiming(GLANCE_TIMING);

signs.Unquote = dual.Quote.swap;

signs.PhoneticQuote = use.Quote
	.start
	.ArcTo(Vector3.right, 1.5)(sign => sign
		.lower(HAND_LENGTH * 2)
		.yaw(0.5, false)
	)
	.away(HAND_LENGTH)
	.withTiming(SWEEP_TIMING);

signs.PhoneticUnquote = dual.PhoneticQuote.swap;

signs.Hyponym = signs.Same
	.unturn
	.pitch(0.5)
	.inward(HAND_LENGTH)
	.ArcTo(Vector3.left, 1)(sign => sign
		.pitch(-0.6)
		.away(HAND_LENGTH + PALM_HEIGHT)
		.withDistance(KNUCKLE_WIDTH * 3)
		.raise(PALM_HEIGHT)
	)
	.withTiming(SOLID_SWEEP_TIMING);

signs.Hypernym = dual.Hyponym.backward;

signs.Send = Sign.heldUp(HandPosition.CIRCLE, 1)
	.pitch(-0.7)
	.raise(HAND_LENGTH)
	.away(-HAND_LENGTH)
	.ArcTo(Vector3.up, 1)(sign => sign
		.withHandShape(HandPosition.MITTEN)
		.away(HAND_LENGTH * 2)
		.raise(KNUCKLE_WIDTH * 2)
	)
	.withTiming(SOLID_SWEEP_TIMING)
	.for(0.4);

signs.Again = signs.Adverbify
	.start
	.withHandShape(HandPosition.FLAT)
	.withDistance(PALM_HEIGHT)
	.away(-HAND_LENGTH)
	.yaw(-0.3)
	.ArcTo(Vector3.down, 6.2).is.away(-KNUCKLE_WIDTH * 0.4)
	.both
	.Left(sign => sign
		.spun(Vector3.x(Math.PI))
		.yaw(-0.6)
		.pitch(0.7)
		.turnOver
	)
	.repeat(2)
	.withTiming(SWING_TIMING)
	.for(2);

signs.Sleep = signs.Tense
	.end
	.onHead(new Vector3(1, 0.5, 1), 1.7)
	.spun(Vector3.z(0.5))
	.yaw(-1)
	.withTiming(GESTURE_TIMING);

signs.Synonym = Sign.heldUp(HandPosition.BOARD)
	.raise(PALM_HEIGHT)
	.both;

signs.Stop = Sign.heldUp(HandPosition.BOARD)
	.away(PALM_HEIGHT);

signs.Lone = signs.Tense
	.end
	.onHead(new Vector3(0, -1, 1), 2.4)
	.yaw(-1)
	.After.is.move(Vector3.x(HAND_LENGTH))
	.After.is.swap
	.withTiming(DOUBLE_STRIKE_TIMING);

signs.Break = signs.With
	.end
	.raise(HAND_LENGTH)
	.After(sign => sign
		.unturn
		.withDistance(PALM_HEIGHT)
		.raise(KNUCKLE_WIDTH * 3)
	)
	.withTiming(FOLLOW_THROUGH_TIMING);

signs.Best = use.Most
	.Left(sign => sign
		.yaw(-0.5, false)
		.turn
		.End.as(
			use.Good
				.swap.end
				.thumbward(HAND_LENGTH)
		)
	)
	.Right(sign => sign
		.yaw(0.5, false)
		.End(sign => sign
			.turnOver
			.lower(PALM_HEIGHT)
			.inward(HAND_LENGTH)
		)
	)
	.End.is.withHandShape(HandPosition.CLAP)
	.arc(Vector3.left, 2)
	.withTiming(SWING_TIMING);

signs.Microwave = signs.Small
	.end
	.yaw(-1.4)
	.away(HAND_LENGTH)
	.raise(HAND_LENGTH)
	.spun(Vector3.y(0.4))
	.All(sign => sign
		.Left.is.spun(Vector3.y(0.6), sign)
	)
	.ArcTo(Vector3.right, 2).is.swap
	.withTiming(Sign.createArcTiming(0.1, 0.9, 0.1))
	.audible;

signs.Write = signs.No
	.swap
	.withHandShape(HandPosition.CONE)
	.Then.is.thumbward(HAND_LENGTH + PALM_HEIGHT)
	.withTiming(Sign.createTiming(0.2, 0.6, 0.2))
	.repeat(3, sign => sign
		.inward(PALM_HEIGHT)
		.End.is.thumbward(-PALM_HEIGHT)
	)
	.roll(0.5)
	.pitch(0.3)
	.for(1);

{ // tap
	const tap = sign => {
		sign = sign.End.is.withHandShape(HandPosition.TAP_0);
		for (let i = 1; i <= 5; i++)
			sign = sign.Then.is.withHandShape(HandPosition[`TAP_${i}`]);
		return sign;
	};

	signs.As = signs.Have.end.right
		.at(signs.Have.end.center)
		.away(KNUCKLE_WIDTH * 1.5)
		.All(tap)
		.withTiming(TAP_TIMING);
	
	use.Forget, signs.Remember = signs.Know
		.end
		.All(tap)
		.palmward(KNUCKLE_WIDTH)
		.inward(KNUCKLE_WIDTH * 3)
		.pitch(-0.15)
		.withTiming(TAP_TIMING);
}

signs.Talk = signs.Say
	.start
	.turnOver
	.withHandShape(HandPosition.UNFOLD)
	.roll(0.6)
	.yaw(0.1)
	.Then.is.withHandShape(HandPosition.FOLD)
	.withTiming(SWING_TIMING);

// wrong timing
signs.Play = signs.With
	.start
	.withHandShape(HandPosition.QUOTE)
	.withDistance(HAND_LENGTH)
	.pitch(0.2)
	.Left.is.roll(0.3)
	.Then.is.swap
	.repeat(3)
	.for(1);

signs.Die = signs.Subject
	.yaw(1.1)
	.pitch(0.5)
	.lower(PALM_HEIGHT + KNUCKLE_WIDTH)
	.Then.is.move(Vector3.x(HAND_LENGTH + PALM_HEIGHT))
	.withTiming(SWING_TIMING);

signs.Fun = Sign.heldUp(HandPosition.FLAT, Math.PI / 2)
	.Then(sign => sign
		.pitch(0.3, false)
		.roll(0.4)
		.palmward(-PALM_HEIGHT)
		.withHandShape(HandPosition.CUP)
	)
	.Start(sign => sign
		.pitch(-0.4, false)
		.roll(-0.4)
		.palmward(PALM_HEIGHT)
	)
	.both
	.Left.is.backward
	.return
	.away(HAND_LENGTH)
	.withTiming(Sign.evenTiming);

signs.Try = signs.With
	.end
	.withHandShape(HandPosition.CUP)
	.further(PALM_HEIGHT)
	.ArcTo(Vector3.forward, 1).as(
		signs.How
			.withHandShape(HandPosition.NUMBER_5)
			.raise(HAND_LENGTH)
	)
	.with({ ease: Interpolation.linear })
	.withTiming(Sign.createFnTiming(n => {
		const times = [0.4];
		for (let i = 0; i < n; i++)
			times.push((i + 1) / n);
		times[n] *= 2;
		return times;
	}))
	.repeat(2, sign => sign.rawBackward)
	.for(0.8);

signs.Call = signs.Hear
	.withHandShape(HandPosition.PHONE)
	.turn
	.outward(PALM_HEIGHT)
	.yaw(0.5);

signs.Ape = signs.Feel
	.end.turn
	.withHandShape(HandPosition.CUP)
	.inward(HAND_LENGTH)
	.pitch(-0.7)
	.both
	.away(-TORSO_THICKNESS / 2);

{ // [Type]
	const order = nums => sign => sign.to(
		...nums
			.map(i => sign => sign.withHandShape(HandPosition[`TAP_${i}`]))
	);

	signs.Type = signs.Same
		.turnOver
		.Left(order([1, 5, 3, 2, 4, 2, 0, 1]))
		.Right(order([0, 2, 1, 4, 2, 5, 1, 0]));
}

signs.Often = use.Of
	.End.is.withHandShape(HandPosition.NUMBER_5);

use.To, signs.Into = use.In
	.Then.Right.is.withHandShape(HandPosition.NUMBER_2);

signs.Cool = signs.Short
	.end
	.onHead(new Vector3(0, 0.2, 1), 1)
	.ArcFrom(Vector3.forward, 1.5)(sign => sign
		.lower(HAND_LENGTH)
		.away(HAND_LENGTH)
	)
	.withTiming(SWING_TIMING);

signs.Eat = signs.Who
	.withHandShape(HandPosition.CUP)
	.yaw(1.1)
	.inward(KNUCKLE_WIDTH * 4)
	.raise(KNUCKLE_WIDTH * 2)
	.After(sign => sign
		.withHandShape(HandPosition.FLAT)
		.palmward(-PALM_HEIGHT)
	)
	.withTiming(SETTLE_TIMING)

signs.Drink = use.Eat
	.end.unturn
	.withHandShape(HandPosition.CURVE)
	.raise(KNUCKLE_WIDTH * 3)
	.away(KNUCKLE_WIDTH * 2)
	.inward(KNUCKLE_WIDTH * 2)
	.ArcFrom(Vector3.forward, 1.5)(sign => sign
		.turn
		.at(FRONT)
		.raise(HAND_LENGTH + PALM_HEIGHT)
	)
	.withTiming(SWING_TIMING);