const toDebug = [];
Object.defineProperty(window, "k", {
	set: v => toDebug.push(v)
});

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
			in: dt / 2,
			out: dt / 2,
			position,
			...createFrame({ out, along, t, position })
		});
	}
	return result;
};

class Sign {
	constructor(left, right = [...left]) {
		[this.left, this.right] = alignSequences(left, right);
		this.duration = getSequenceDuration(this.left);
	}
	get start() {
		return this.slice(0, 1);
	}
	get end() {
		return this.slice(-1);
	}
	get head() {
		return this.slice(0, -1);
	}
	get tail() {
		return this.slice(1);
	}
	slice(a, b) {
		return new Sign(
			this.left.slice(a, b),
			this.right.slice(a, b)
		);
	}
	get rightHand() {
		return new Sign([], this.right);
	}
	get leftHand() {
		return new Sign(this.left, []);
	}
	get both() {
		return new Sign(this.right);
	}
	get swap() {
		return new Sign(this.right, this.left);
	}
	get rollOver() {
		return this.forLeft(sign => sign.turnOver);
	}
	get backward() {
		const reverse = hand => this.getHandTiming(hand)(
			...this[hand].toReversed()
		);
		return new Sign(
			reverse("left"),
			reverse("right")
		);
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
		return this.roll(Math.PI);
	}
	get unturn() {
		return this.roll(-Math.PI / 2);
	}
	get hand() {
		if (this.left.length > this.right.length)
			return "left";
		return "right";
	}
	get center() {
		return this.getAverage(frame => frame.position);
	}
	get facing() {
		return this.getAverage(frame => frame.pointer.normalized).normalized;
	}
	get toRightHand() {
		return this.rightHand.center.minus(this.leftHand.center);
	}
	get timing() {
		return this.getHandTiming(this.hand);
	}
	getAverage(extract) {
		const getValues = hand => hand
			.filter(frame => !frame.delay)
			.map(extract);
		return Vector3.avg([
			...getValues(this.left).map(pos => reflect.times(pos)),
			...getValues(this.right)
		]);
	}
	forLeft(fn) {
		return this.forBoth(fn, x => x);
	}
	forRight(fn) {
		return this.forBoth(x => x, fn);
	}
	forBoth(fnLeft, fnRight) {
		return Sign.of(fnLeft(this.leftHand), fnRight(this.rightHand));
	}
	forStart(fn) {
		const { start, tail } = this;
		return fn(start).for(start.duration).then(tail);
	}
	forEnd(fn) {
		const { head, end } = this;
		return head.then(fn(end).for(end.duration));
	}
	toLeft(fn) {
		return this.to(sign => sign.forLeft(fn));
	}
	toRight(fn) {
		return this.to(sign => sign.forRight(fn));
	}
	getHandTiming(hand) {
		return Sign.createTiming(...getSequenceTiming(this[hand]));
	}
	withTiming(left, right = left) {
		return new Sign(
			left(...this.left),
			right(...this.right)
		);
	}
	withMotion(sign) {
		const onlyMotion = frame => ({ position: frame.position });
		return this.withFrames(
			sign.right.map(onlyMotion),
			sign.left.map(onlyMotion)
		);
	}
	withFrames(framesRight, framesLeft = framesRight) {
		const combine = (curr, rest) => {
			rest = Sign.asFrames(rest);
			if (curr.length < rest.length)
				curr = rest.map(() => curr[0]);

			return curr.map((frame, i) => {
				if (frame.delay) return frame;
				return { ...frame, ...rest[i] };
			});
		};

		return Sign.keyframed(
			{},
			combine(this.right, framesRight),
			combine(this.left, framesLeft)
		);
	}
	map(fnLeft, fnRight = fnLeft) {
		const map = (arr, fn) => arr.map(frame => {
			const changed = fn(frame);

			if (frame.delay)
				return {
					...frame,
					in: changed.in,
					out: changed.out,
					ease: changed.ease
				};
			
			return changed;
		});
		return new Sign(
			map(this.left, fnLeft),
			map(this.right, fnRight)
		);
	}
	mapLeft(fn) {
		return this.map(fn, x => x);
	}
	mapRight(fn) {
		return this.map(x => x, fn);
	}
	with(left, right = left) {
		left = Sign.asFrame(left);
		left = Sign.asFrame(right);
		return this.map(
			frame => ({ ...frame, ...left }),
			frame => ({ ...frame, ...right })
		);
	}
	withHandShape(left, right = left) {
		return this.with({ hand: left }, { hand: right });
	}
	rotateAngle(addAngle, angle, atWrist = true) {
		return this.map(frame => ({
			...addAngle(frame, angle, atWrist)
		}));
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
	then(sign) {
		return Sign.sequence([this, sign]);
	}
	to(...changes) {
		const signs = [this];
		for (const change of changes)
			signs.push(change(signs.at(-1).end));
		return Sign.composite(...signs);
	}
	times(count) {
		return Sign.sequence(new Array(count).fill(this));
	}
	persist(time) {
		return this.then(this.end.for(time));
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
	spun(angle, point, axis = "z") {
		if (typeof angle === "number") angle = Vector3[axis](angle);
		return this.transformedAt(
			Matrix4.rotation(angle),
			point
		);
	}
	move(displacement, local = false) {
		const move = Matrix4.translation(displacement);
		return this.transformed(move, local ? move.under(reflect) : move);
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
	outward(x) {
		return this.map(frame => ({
			...frame,
			position: frame.position.plus(
				frame.pointer.normalized.times(x)
			)
		}));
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
	draw(time) {
		const sample = (hand, left) => samplePose(hand, time, pose => ({
			...pose,
			wrist: getSimpleWristInfo(transformWrist(
				pose, left ? reflect : Matrix4.identity()
			), left)
		}));
		const left = sample(this.left, true);
		const right = sample(this.right, false);

		if (left && right)
			drawBody(left, right);
	}
	static of({ left }, { right }) {
		return new Sign(left, right);
	}
	static sequence(signs) {
		return new Sign(
			signs.flatMap(sign => sign.left),
			signs.flatMap(sign => sign.right)
		);
	}
	static composite(...signs) {
		return Sign.sequence(signs).for(1);
	}
	static smooth(left, right = left) {
		const framesOf = poses => poses.map(
			([duration, pose]) => ({
				in: duration / 2,
				out: duration / 2,
				ease: Interpolation.smooth,
				position: pose.wrist.position,
				pointer: pose.wrist.pointer,
				roll: pose.wrist.roll,
				hand: pose.hand
			})
		);
		return Sign.keyframed(
			framesOf(left),
			framesOf(right)
		);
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
			delay: frame.delay ?? global.delay ?? false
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
	static staticHands(hand, pointer, roll, left, right = left) {
		const transformFrame = ([duration, position, pointer, roll]) => ({
			in: 0,
			out: duration,
			position, pointer, roll
		});
		return Sign.keyframed(
			{ hand, pointer, roll },
			left.map(transformFrame),
			right.map(transformFrame)
		);
	}
	static gesture(hand, pointer, roll, ...positions) {
		return Sign.keyframed(
			{ hand, pointer, roll },
			positions.map(position => ({ position }))
		).for(1);
	}
	static heldUp(hand, roll = 0) {
		return Sign.gesture(
			hand,
			new Vector3(0, -1, 0.1), roll,
			HELD_UP
		);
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
				in: durations[i],
				out: i === frames.length - 1 ? durations.at(-1) : 0
			}));
		};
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
		return Sign.createTiming(1, ...frames.map(() => 1))(...frames);
	}
}

const signs = { __proto__: null };

const GESTURE_TIMING = Sign.createTiming(0.3, 0.7);
const GROW_TIMING = Sign.createTiming(0.1, 0.6, 0.3);
const SWING_TIMING = Sign.createArcTiming(0.3, 0.2, 0.5);
const BOUNCE_TIMING = Sign.createTiming(0.15, 0.15, 0.2, 0.5);
const SETTLE_TIMING = Sign.createTiming(0.2, 0.3, 0.5);
const DOUBLE_STRIKE_TIMING = Sign.createTiming(0.2, 0.2, 0.2, 0.4);
const SWEEP_TIMING = Sign.createArcTiming(0.3, 0.4, 0.3);
const SOLID_SWEEP_TIMING = Sign.createArcTiming(0.2, 0.3, 0.5);
const PUSHED_TIMING = Sign.createArcTiming(0.1, 0.4, 0.5);

signs.empty = Sign.keyframed(
	{}, Sign.createTiming(0.5, 0.5)(DEFAULT_POSE)
);

signs.More = Sign.keyframed(
	{
		pointer: new Vector3(-1, 0.1, 0.5),
		roll: Math.PI
	},
	GROW_TIMING(
		atDistance("y", 0.1),
		atDistance("y", 2)
	),
	GROW_TIMING(
		atDistance("y", -1.2),
		atDistance("y", -4)
	)
).rollOver;

signs.Less = signs.More.backward;

[signs.Most, signs.Least] = [signs.More, signs.Less]
	.map(sign => sign
		.withFrames([{}, { hand: HandPosition.FIST }])
		.withTiming(SWING_TIMING)
	);

signs.Same = Sign.keyframed(
	{
		pointer: new Vector3(-0.2, 0, 1),
		roll: Math.PI,
		toElbow: FROM_FRONT
	},
	GESTURE_TIMING(SMALL_CIRCLE.at(0.2))
).both;

signs.Other = signs.Same
	.to(sign => sign.further(HAND_LENGTH * 2))
	.withTiming(GROW_TIMING);

signs.The = signs.Same.rightHand.withFrames(
	GROW_TIMING(
		{
			hand: HandPosition.CUP,
			roll: 0,
			toElbow: FROM_FRONT.times(new Vector3(1, -1, 1))
		},
		{
			hand: HandPosition.FLAT,
			roll: Math.PI
		}
	)
);

signs.No = signs.The.start
	.withTiming(GESTURE_TIMING)
	.at(SMALL_CIRCLE.at(0.5));

signs.Yes = signs.No.turn.withHandShape(HandPosition.FLAT);

signs.May = signs.Yes.withFrames([
	{ roll: -0.5 }, { roll: 0.5 }
]).turn.times(2).for(1);

signs.Big = signs.Same.unturn
	.to(sign => sign.further(ARM_LENGTH))
	.withTiming(GROW_TIMING);

signs.Small = signs.Big.backward;

signs.Amount = signs.More
	.spun(-Math.PI / 4)
	.withHandShape(HandPosition.CLAW);

signs.Love = Sign.keyframed(
	{
		pointer: new Vector3(-0.5, -0.5, -0.1),
		roll: Math.PI / 2
	},
	SETTLE_TIMING(
		onChest(-0.5, -0.6, 5),
		onChest(-0.5, -0.6, 0.4)
	)
);

signs.Have = signs.Love.both;

signs.Feel = signs.Love.for(0.4).then(Sign.keyframed(
	{
		pointer: new Vector3(-1, -0.3, 0),
		roll: Math.PI / 2
	},
	Sign.createTiming(0.2, 0.4)(
		onChest(0.7, 0.4, 0.4)
	)
));

signs.Sense = signs.Feel.withHandShape(HandPosition.CLAW);

signs.Do = Sign.keyframed(
	{
		hand: HandPosition.CUP,
		roll: Math.PI
	},
	Sign.createTiming(0.1, 0.3, 0.6)(
		{
			position: atDistance("x", 1),
			pointer: new Vector3(-0.2, -0.2, 1)
		},
		{
			position: onChest(0.8, -1.2, 4),
			pointer: new Vector3(1, -1, -0.2),
			toElbow: bent(1),
			roll: 3
		}
	)
).both;

signs.Not = Sign.keyframed(
	{ pointer: new Vector3(-1, -1, 0.2) },
	GESTURE_TIMING(SMALL_CIRCLE.at(0.3))
).both.outward(FORE_ARM_LENGTH + PALM_HEIGHT);

signs.Need = Sign.keyframed(
	{
		hand: HandPosition.CUP,
		roll: Math.PI
	},
	GESTURE_TIMING({
		position: REST_ELBOW,
		pointer: new Vector3(1, 0, 0.2),
	}),
	GESTURE_TIMING({
		position: NECK.minus(Vector3.y(UPPER_ARM_LENGTH)),
		pointer: new Vector3(1, -0.5, 0.2)
	}),
	true
).rollOver.outward(FORE_ARM_LENGTH + PALM_HEIGHT);
signs.Want = Sign.heldUp(HandPosition.CURVE, Math.PI / 2);
signs.Just = signs.Want.both
	.withDistance(PALM_HEIGHT)
	.at(FRONT)
	.raise(HAND_LENGTH);
signs.Close = Sign.heldUp(HandPosition.PINCH, Math.PI / 2);
signs.Far = Sign.heldUp(HandPosition.UNPINCH, Math.PI / 2);
signs.One = Sign.heldUp(HandPosition.ONE);
signs.To = Sign.heldUp(HandPosition.TWO);
signs.For = Sign.heldUp(HandPosition.FOUR);
signs.Even = Sign.composite(
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.TWO, Math.PI),
	Sign.heldUp(HandPosition.FOUR, Math.PI)
).both;
signs.Odd = Sign.composite(
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.ONE, Math.PI),
	Sign.heldUp(HandPosition.THREE, Math.PI),
	Sign.heldUp(HandPosition.FIVE, Math.PI)
).both;

signs.It = Sign.heldUp(HandPosition.CROSSED);
signs.Be = Sign.heldUp(HandPosition.FLAT, Math.PI / 2);

signs.Back = Sign.keyframed(
	{
		hand: HandPosition.THUMBS_UP,
		pointer: new Vector3(-1, -1, -0.1),
	},
	GROW_TIMING(
		onChest(-0.8, -1.2, 10),
		onChest(-1, -1.4, 0)
	)
);

{ // [Say] signs
	const SAY_START = FRONT_OF_FACE
		.plus(new Vector3(PALM_HEIGHT, PALM_HEIGHT, 0));

	const createSaySign = end => Sign.keyframed(
		{},
		Sign.createTiming(0.3, 0.3, 0.4)(
			{
				position: SAY_START,
				pointer: new Vector3(-0.2, -1, 0.2),
				roll: 2
			},
			end
		)
	);

	signs.Say = createSaySign({
		position: REST_ELBOW.plus(Vector3.z(FORE_ARM_LENGTH + PALM_HEIGHT)),
		pointer: new Vector3(0.1, 0, 1),
		roll: Math.PI
	});
	signs.Tell = createSaySign({
		position: SAY_START.plus(Vector3.z(ARM_LENGTH * 0.6)),
		pointer: new Vector3(-0.2, -1, 0),
		roll: Math.PI / 2,
		toElbow: bent(-1)
	});
	signs.Ask = createSaySign({
		position: onChest(1, -3, 15),
		pointer: new Vector3(-0.1, -1, 0),
		roll: Math.PI / 2,
		toElbow: bent(-0.5)
	});
}

signs.I = Sign.keyframed(
	{
		hand: HandPosition.THUMBS_UP,
		pointer: new Vector3(-1, -1, 0.5),
		roll: 1
	},
	GESTURE_TIMING(FRONT)
).raise(PALM_HEIGHT);

signs.You = Sign.keyframed(
	{
		hand: HandPosition.ONE,
		pointer: new Vector3(-0.2, 0.1, 1),
	},
	GESTURE_TIMING(SHOULDER)
).outward(FORE_ARM_LENGTH);

signs.We = Sign.composite(
	signs.You,
	signs.I,
	signs.You
);

{ // [Know] signs
	const knowDir = new Vector3(0.4, -0.6, 0.4);

	signs.Think = Sign.keyframed(
		{
			hand: HandPosition.WEAK_POINT,
			pointer: new Vector3(-1, -0.5, -0.3),
			toElbow: bent(-1)
		},
		GESTURE_TIMING(
			onHead(new Vector3(0.4, -0.3, 0.2), 1.6)
		)
	);

	signs.Autism = signs.Think.both;

	signs.Know = Sign.keyframed(
		{
			hand: HandPosition.CUP,
			pointer: new Vector3(-0.6, -1, -0.2),
			roll: 0.5
		},
		SETTLE_TIMING(
			onHead(knowDir, 1.7),
			onHead(knowDir, 1.2)
		)
	);

	signs.Mind = signs.Know.both;

	signs.Forget = signs.Know.to(sign => sign
		.withHandShape(HandPosition.FLAT)
		.at(onHead(knowDir, 3))
	).withTiming(BOUNCE_TIMING);
}

signs.Very = Sign.keyframed(
	{
		pointer: new Vector3(0.7, -1, 0.1),
		toElbow: bent(1),
		roll: Math.PI
	},
	GESTURE_TIMING(FRONT)
).both.raise(HAND_LENGTH).outward(PALM_HEIGHT);

const TOSS_TIMING = Sign.createTiming(0.05, 0.2, 0.2, 0.05);

{ // [This] signs
	const toss = ({ normalized: dir }, roll, rest) => {
		return Sign.keyframed(
			{ hand: HandPosition.ONE },
			TOSS_TIMING(
				rest,
				{
					pointer: dir,
					ease: overshoot,
					position: rest.position
						.plus(dir.times(FORE_ARM_LENGTH + PALM_HEIGHT))
						.plus(Vector3.y(FORE_ARM_LENGTH - HAND_LENGTH * 0.75)),
					roll
				},
				rest
			)
		);
	};

	const UP = {
		position: BESIDE_HEAD,
		pointer: new Vector3(-0.1, -1, 0),
		roll: -1
	};

	signs.This = toss(new Vector3(0.2, -1, -0.7), -Math.PI, UP);
	signs.These = signs.This.withHandShape(HandPosition.TWO);

	signs.That = toss(new Vector3(0.5, -1, 0.7), 0.5, UP);
	signs.Those = signs.That.withHandShape(HandPosition.TWO);

	const DOWN = {
		...UP,
		pointer: new Vector3(0.2, 0, 1),
		position: BIG_CIRCLE.at(0.6)
	};

	signs.There = toss(new Vector3(0.1, 1, 0.7), 0, DOWN);
	signs.PluralThere = signs.There.withHandShape(HandPosition.TWO);

	signs.Here = toss(new Vector3(0.1, 1, 0.1), 0, {
		...DOWN,
		pointer: new Vector3(0.2, 0.5, 1)
	});
}

signs.Let = Sign.keyframed(
	{},
	GESTURE_TIMING(signs.More.right[0]),
	GESTURE_TIMING(signs.More.left[0])
).map(frame => ({
	...frame,
	pointer: new Vector3(-1, 0, 0.2)
})).swap.rollOver.swap;

signs.And = Sign.keyframed(
	{ pointer: new Vector3(-1, -1, 0, 0.3) },
	GESTURE_TIMING(onHead(new Vector3(0.35, -1, 0.3), 2))
).both;

signs.Or = Sign.keyframed(
	{
		hand: HandPosition.FIST,
		roll: Math.PI * 0.55,
		ease: Interpolation.LINEAR
	},
	Sign.untimed(Vector3.origin),
	Sign.untimed(new Vector3(0, -PALM_WIDTH, 0)),
	true
)
	.at(SMALL_CIRCLE.at(0.3))
	.to(sign => sign.move(new Vector3(
		PALM_HEIGHT / 2, PALM_HEIGHT * 2, -PALM_HEIGHT * 2
	)))
	.with(
		{ pointer: new Vector3(-1, -0.3, 0.5), toElbow: bent(0.5) },
		{ pointer: new Vector3(-1, 0.3, 1) }
	)
	.withTiming(Sign.createTiming(0.3, 0.3, 0.4));

signs.Thing = Sign.keyframed(
	{
		position: FRONT,
		hand: HandPosition.SMALL_CUP,
		toElbow: bent(0.3)
	},
	GESTURE_TIMING({
		position: FRONT,
		pointer: new Vector3(-1, -0.3, 1),
	}),
	GESTURE_TIMING({
		position: FRONT,
		pointer: new Vector3(-1, 0.3, 1),
		roll: Math.PI
	})
)
	.wider(PALM_WIDTH, "y")
	.outward(KNUCKLE_WIDTH);

signs.Many = signs.Thing
	.swap.rollOver.swap.withHandShape(HandPosition.FIST)
	.closer(PALM_WIDTH / 2)
	.to(sign => sign.swap.both.withHandShape(HandPosition.FIVE));

signs.Much = signs.Many.withFrames([
	{}, { hand: HandPosition.CUP }
]);

signs.Some = signs.Much.end.upsideDown.with({
	pointer: new Vector3(-1, -0.3, 1)
}).outward(KNUCKLE_WIDTH).withTiming(GESTURE_TIMING);

signs.Few = signs.Many.upsideDown;

signs.Hope = Sign.composite(
	signs.Thing.withHandShape(HandPosition.FIST),
	Sign.simple({
		position: SMALL_CIRCLE.at(0.5),
		pointer: new Vector3(0.2, 0, 1),
		hand: HandPosition.FIVE,
		roll: Math.PI / 2,
		toElbow: bent(1)
	}).both
).withTiming(SWING_TIMING);

signs.Who = Sign.keyframed(
	{
		hand: HandPosition.FIVE,
		pointer: new Vector3(0, -1, 0.2),
		roll: Math.PI,
		toElbow: bent(0.4)
	},
	GESTURE_TIMING(FRONT_OF_FACE)
);

signs.A = signs.Who
	.with({
		hand: HandPosition.FIST,
		pointer: new Vector3(-1, -1, 0.2),
		roll: -Math.PI / 2
	});

signs.Why = Sign.keyframed(
	{
		pointer: new Vector3(0.5, -1, 0.2),
		roll: Math.PI
	},
	GESTURE_TIMING(SHOULDER)
).outward(ARM_LENGTH * 0.7).both;

signs.What = signs.Why
	.lower(UPPER_ARM_LENGTH)
	.closer(HAND_LENGTH)
	.with({
		roll: Math.PI * 0.7,
		toElbow: bent(0.4)
	});

signs.Where = signs.Let.rightHand
	.at(onHead(new Vector3(0, -0.3, 1), 1.6));

signs.Of = signs.Or.start.at(FRONT).rollOver.swap
	.to(sign => sign
		.further(SHOULDER_WIDTH)
		.wider(SHOULDER_WIDTH)
		.with({}, {
			pointer: new Vector3(-1, -1, -0.4),
			toElbow: bent(0.5)
		})
	)
	.withTiming(SWING_TIMING);

signs.From = signs.Of.backward;

signs.Take = Sign.keyframed(
	{},
	[],
	GROW_TIMING(
		{
			position: BIG_CIRCLE.at(0.8),
			pointer: new Vector3(0.1, -0.3, 1),
			toElbow: bent(0.2, 0.4),
			hand: HandPosition.CLAW
		},
		{
			position: SMALL_CIRCLE.at(0.2),
			pointer: new Vector3(-0.5, -0.3, 1),
			toElbow: bent(0.2, -0.1),
			hand: HandPosition.FIST
		}
	)
);

signs.Get = signs.Take.turnOver.withHandShape(HandPosition.CUP);
signs.Give = signs.Get.backward;
signs.Put = signs.Take.backward;
signs.Learn = Sign.of(signs.Get, signs.Know).withTiming(GROW_TIMING);
signs.Teach = Sign.of(signs.Give, signs.Know).withTiming(GROW_TIMING);

signs.Go = Sign.keyframed(
	{ roll: Math.PI / 2 },
	[],
	arc(NEAR_CIRCLE.at(0.6), SHOULDER_CIRCLE.at(1), Vector3.down, 1, ({ along, t }) => ({
		pointer: along,
		toElbow: bent(0.4 * (1 - t), 0.3 * (1 - t)),
		hand: lerp(HandPosition.FIST, HandPosition.FIVE, t),
	}))
).withTiming(SWING_TIMING);

signs.Come = signs.Go.backward;

signs.Adverbify = Sign.keyframed(
	{
		pointer: new Vector3(-1, 0, 0.7),
		roll: 0.5,
		toElbow: bent(-0.2)
	},
	Sign.untimed(SMALL_CIRCLE.at(1)),
	Sign.untimed(SMALL_CIRCLE.at(0))
)
	.to(sign => sign.swap, sign => sign.swap)
	.spun(-0.5, SMALL_CIRCLE.position, "x")
	.withTiming(DOUBLE_STRIKE_TIMING);

signs.All = Sign.keyframed(
	{
		pointer: new Vector3(-0.5, -0.1, 1),
		roll: Math.PI
	},
	arc(SMALL_CIRCLE.at(0.9), SMALL_CIRCLE.at(0.1), Vector3.right, Math.PI * 0.9, ({ t }) => ({
		toElbow: bent(t * 0.4, -t * 0.2)
	}))
).both.withTiming(SWEEP_TIMING);

signs.Every = Sign.simple(arc(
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
			hand: HandPosition.ONE,
			pointer: out
		})
	)).inward(PALM_HEIGHT).withTiming(Sign.createArcTiming(0.3, 0.2, 0.1));

	signs.Each = Sign.composite(
		pointTo(SHOULDER_CIRCLE.at(0.85)),
		pointTo(SHOULDER_CIRCLE.at(1.05)),
		pointTo(SHOULDER_CIRCLE.at(1.25))
	).swap;

	signs.Any = Sign.composite(
		pointTo(BIG_CIRCLE.at(0.8)).swap,
		pointTo(BIG_CIRCLE.at(0.8)),
		pointTo(BIG_CIRCLE.at(1.05)).swap
	);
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
).toLeft(sign => sign.pitch(-1.3));

{ // [Cause] signs
	signs.Cause = signs.Same
		.with({ toElbow: bent(1, -1) })
		.unturn
		.yaw(-1.5)
		.closer(HAND_LENGTH)
		.raise(PALM_HEIGHT)
		.toLeft(sign => sign.pitch(0.4))
		.toRight(sign => sign.pitch(-0.4))
		.withTiming(BOUNCE_TIMING)

	signs.Then = signs.Cause
		.swap
		.forLeft(sign => sign
			.head
			.raise(PALM_HEIGHT)
			.to(sign => sign.yaw(Math.PI / 2))
		)
		.withTiming(DOUBLE_STRIKE_TIMING);

	signs.Than = signs.Then
		.forLeft(sign => sign
			.forEnd(sign => sign
				.unturn
				.withHandShape(HandPosition.FIST)
			)
		);

	signs.Because = signs.Cause
		.raise(HAND_LENGTH)
		.forRight(sign => sign
			.head
			.withTiming(SWING_TIMING)
			.forEnd(() => Sign.simple(arc(
				sign.center, FRONT, Vector3.right, Math.PI, ({ t }) => ({
					pointer: lerp(sign.end.right[0].pointer, new Vector3(-0.3, 0.2, 1), t),
					roll: t * Math.PI / 2
				})
			)).withTiming(PUSHED_TIMING))
		);

	signs.Reason = signs.Because.upsideDownMotion.swap;
}

{ // [Time] signs
	signs.Now = signs.Thing
		.withHandShape(HandPosition.FLAT)
		.swap
		.forLeft(sign => sign.turn.raise(HAND_LENGTH - KNUCKLE_WIDTH * 2))
		.toLeft(sign => sign.lower(HAND_LENGTH))
		.withTiming(SWING_TIMING);

	const time = t => Vector3.lerp(signs.Now.leftHand.end.center, REST_ELBOW, -t);

	signs.Before = signs.Now
		.forLeft(sign => sign.withFrames([
			time(0.3),
			time(-1)
		]));
		
	signs.After = signs.Now
		.forLeft(sign => sign.withFrames([
			time(-0.3),
			time(1)
		]));

	signs.Time = signs.Now
		.forLeft(sign => sign.withFrames([
			time(-0.1),
			time(0.1)
		]))
		.times(2)
		.withTiming(Sign.evenTiming)
		.for(1);

	signs.Yet = signs.Now
		.spun(
			signs.Now.rightHand.end.facing.times(-Math.PI / 2),
			signs.Now.rightHand.end.center
		)
		.away(HAND_LENGTH)
		.forLeft(sign => sign
			.yaw(Math.PI / 2)
			.inward(HAND_LENGTH - KNUCKLE_WIDTH)
			.raise(KNUCKLE_WIDTH * 2)
		);
}

// signs.Tense = signs.Small.end
// 	.to(sign => sign
// 		.with({ pointer: Vector3.forward })
// 		.withDistance(PALM_THICKNESS)
// 	)
// 	.yaw(-Math.PI / 4)
// 	.withTiming(SWING_TIMING);