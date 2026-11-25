class Sign {
	constructor(left, right = [...left]) {
		this.left = left;
		this.right = right;
		alignSequences(this.left, this.right);
		this.duration = getSequenceDuration(this.left);
	}
	get both() {
		return new Sign(this.right);
	}
	get other() {
		return new Sign(this.right, this.left);
	}
	get rollOver() {
		return this.map(frame => ({
			...frame,
			roll: frame.roll + Math.PI
		}), frame => frame);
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
	get hand() {
		if (this.left.length > this.right.length)
			return "left";
		return "right";
	}
	get timing() {
		return this.getHandTiming(this.hand);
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
	map(fnLeft, fnRight = fnLeft) {
		return new Sign(
			this.left.map(fnLeft),
			this.right.map(fnRight)
		);
	}
	withHandShape(left, right = left) {
		return this.map(
			frame => ({ ...frame, hand: left }),
			frame => ({ ...frame, hand: right })
		);
	}
	then(sign) {
		return Sign.sequence([this, sign]);
	}
	times(count) {
		return Sign.sequence(new Array(count).fill(this));
	}
	for(duration) {
		const factor = duration / this.duration;
		return this.map(frame => scaleFrameDuration(frame, factor));
	}
	transformed(matrix) {
		const flip = Matrix4.scale(new Vector3(-1, 1, 1));
		return this.map(
			pose => transformWrist(pose, Matrix4.mulMatrices([
				flip,
				matrix,
				flip
			])),
			pose => transformWrist(pose, matrix)
		);
	}
	spun(angle, point = FRONT) {
		return this.transformed(Matrix4.mulMatrices([
			Matrix4.translation(point),
			Matrix4.rotation(Vector3.z(angle)),
			Matrix4.translation(point.inverse)
		]));
	}
	draw(body, time) {
		const left = samplePose(this.left, time);
		const right = samplePose(this.right, time);

		if (left && right)
			body.draw(left, right);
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
	static keyframed(global, keyframesRight, keyframesLeft = []) {
		const framesOf = (frames, left) => frames.map(
			frame => {
				return {
					in: frame.in ?? global.in ?? 0.5,
					out: frame.out ?? global.out ?? 0.5,
					ease: frame.ease ?? global.ease ?? Interpolation.smooth,
					position: frame.position ?? global.position,
					pointer: frame.pointer ?? global.pointer,
					roll: frame.roll ?? global.roll ?? 0,
					toElbow: frame.toElbow ?? global.toElbow ?? Vector3.left,
					hand: frame.hand ?? global.hand ?? HandPosition.FLAT
				};
			}
		);

		return new Sign(
			framesOf(keyframesLeft, true),
			framesOf(keyframesRight, false)
		);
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
			onChest(1.3, -1.5, 20)
		);
	}
	static createTiming(...durations) {
		return (...frames) => {
			return frames.map((frame, i) => ({
				...(frame instanceof Vector3 ? {
					position: frame
				} : frame),
				in: durations[i],
				out: i === frames.length - 1 ? durations.at(-1) : 0
			}));
		};
	}
	static untimed(...frames) {
		return Sign.createTiming(...frames.map(() => 1))(...frames);
	}
}

const signs = { __proto__: null };

const GESTURE_TIMING = Sign.createTiming(0.3, 0.7);

signs.empty = Sign.keyframed(
	{}, Sign.createTiming(0.5, 0.5)(DEFAULT_POSE)
);

signs.Big = Sign.keyframed(
	{
		pointer: new Vector3(-0.2, 0, 1),
		roll: Math.PI / 2
	},
	Sign.createTiming(0.1, 0.6, 0.3)(
		atDistance("x", 1),
		atDistance("x", 4)
	)
).both;

signs.Small = signs.Big.backward;

signs.More = Sign.keyframed(
	{
		pointer: new Vector3(-1, 0.2, 0.5),
		roll: Math.PI,
		rollOver: true
	},
	signs.Big.timing(
		atDistance("y", 0.1),
		atDistance("y", 2)
	),
	signs.Big.timing(
		atDistance("y", -1.2),
		atDistance("y", -4)
	)
).rollOver;

signs.Less = signs.More.backward;

signs.The = Sign.keyframed(
	{
		pointer: new Vector3(0, 0, 1),
		position: atDistance("x", 2)
	},
	Sign.createTiming(0.1, 0.5, 0.3)(
		{
			roll: 0,
			hand: HandPosition.CUP,
		},
		{
			roll: Math.PI,
			hand: HandPosition.FLAT
		}
	)
);

signs.Same = Sign.keyframed(
	{
		pointer: signs.Big.left[0].pointer,
		roll: Math.PI,
		toElbow: FROM_FRONT
	},
	GESTURE_TIMING(
		atDistance("x", 1)
	)
).both;

signs.Other = Sign.keyframed(
	{
		pointer: new Vector3(-0.2, 0, 1),
		roll: Math.PI
	},
	Sign.createTiming(0.1, 0.6, 0.3)(
		atDistance("x", 1),
		atDistance("x", 2.5)
	)
).both;

signs.Amount = signs.More
	.spun(-Math.PI / 4)
	.withHandShape(HandPosition.CLAW);

signs.Love = Sign.keyframed(
	{
		pointer: new Vector3(-0.5, -0.5, -0.1),
		roll: Math.PI / 2
	},
	Sign.createTiming(0.2, 0.3, 0.5)(
		onChest(-0.3, -0.4, 5),
		onChest(-0.3, -0.4, 0.4)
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
			toElbow: new Vector3(-1, 0, -1),
			roll: 3
		}
	)
).both;

signs.Not = Sign.keyframed(
	{ pointer: new Vector3(-1, -1, 0) },
	GESTURE_TIMING(
		onChest(-0.5, -0.5, 5)
	)
).both;

signs.Want = Sign.heldUp(HandPosition.CURVE, Math.PI / 2);
signs.Close = Sign.heldUp(HandPosition.PINCH, Math.PI / 2);
signs.Far = Sign.heldUp(HandPosition.UNPINCH, Math.PI / 2);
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
	signs.Big.timing(
		onChest(-0.8, -1.2, 10),
		onChest(-1, -1.4, 0)
	)
);

{ // [Say] signs
	const SAY_START = onChest(0.6, -1.2, 8);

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
		position: onChest(1, 0, 30),
		pointer: new Vector3(0.1, 0, 1),
		roll: Math.PI
	});
	signs.Tell = createSaySign({
		position: SAY_START.plus(Vector3.z(ARM_LENGTH * 0.6)),
		pointer: new Vector3(-0.2, -1, 0),
		roll: Math.PI / 2
	});
	signs.Ask = createSaySign({
		position: onChest(1, -3, 15),
		pointer: new Vector3(-0.1, -1, 0),
		roll: Math.PI / 2
	});
}

signs.I = Sign.keyframed(
	{
		hand: HandPosition.THUMBS_UP,
		pointer: new Vector3(-1, -1, 0.5)
	},
	GESTURE_TIMING(
		onChest(0.3, -0.2, 5)
	)
);

signs.You = Sign.keyframed(
	{
		hand: HandPosition.ONE,
		pointer: new Vector3(-0.2, 0, 1),
	},
	GESTURE_TIMING(
		onChest(0.3, -0.4, 40)
	)
);

signs.We = Sign.composite(
	signs.You,
	signs.I,
	signs.You
);

{ // [Know] signs
	const knowDir = new Vector3(0.4, -0.4, 0.4);

	signs.Think = Sign.keyframed(
		{
			hand: HandPosition.WEAK_POINT,
			pointer: new Vector3(-1, -0.5, -0.3)
		},
		GESTURE_TIMING(
			onHead(new Vector3(0.4, -0.1, 0.2), 2)
		)
	);

	signs.Autism = signs.Think.both;
	
	signs.Know = Sign.keyframed(
		{
			hand: HandPosition.CUP,
			pointer: new Vector3(-0.9, -1, -0.2),
			roll: 0.5
		},
		GESTURE_TIMING(
			onHead(knowDir, 1.1)
		)
	);

	signs.Mind = signs.Know.both;
	
	signs.Forget = signs.Know.then(Sign.keyframed(
		{
			...signs.Know.right[0],
			hand: HandPosition.FLAT
		},
		Sign.untimed(onHead(knowDir, 3))
	)).withTiming(
		Sign.createTiming(0.3, 0.2, 0.5)
	);
}

signs.Very = Sign.keyframed(
	{
		pointer: new Vector3(0.7, -1, 0.1),
		toElbow: new Vector3(-1, 0, -1),
		roll: -Math.PI
	},
	GESTURE_TIMING(
		onChest(0.2, -0.8, 10)
	)
).both;

const TOSS_TIMING = Sign.createTiming(0.05, 0.2, 0.2, 0.05);

{ // [This] signs
	const toss = ({ normalized: dir }, roll) => {
		const rest = {
			position: BESIDE_HEAD,
			pointer: new Vector3(-0.1, -1, 0),
			roll: -1
		};
		return Sign.keyframed(
			{ hand: HandPosition.ONE },
			TOSS_TIMING(
				rest,
				{
					pointer: dir,
					ease: overshoot,
					position: BESIDE_HEAD
						.plus(dir.times(FORE_ARM_LENGTH + PALM_HEIGHT))
						.plus(Vector3.y(FORE_ARM_LENGTH - HAND_LENGTH * 0.75)),
					roll
				},
				rest
			)
		);
	};

	signs.This = toss(new Vector3(0.2, -1, -0.7), -1.5);
	signs.These = signs.This.withHandShape(HandPosition.TWO);

	signs.That = toss(new Vector3(0.5, -1, 0.7), 0.5);
	signs.Those = signs.That.withHandShape(HandPosition.TWO);

	signs.There = toss(new Vector3(0.1, 1, 0.7), 0);
	signs.PluralThere = signs.There.withHandShape(HandPosition.TWO);

	signs.Here = toss(new Vector3(0.1, 1, 0.1), 0);
}

signs.Thing = Sign.keyframed(
	{
		position: FRONT,
		hand: HandPosition.SMALL_CUP,
		toElbow: new Vector3(-1, 0, -0.3)
	},
	GESTURE_TIMING({
		position: onChest(0.15, -0.1, FRONT_Z),
		pointer: new Vector3(-1, -0.3, 1),
	}),
	GESTURE_TIMING({
		position: onChest(0.15, 0.1, FRONT_Z),
		pointer: new Vector3(-1, 0.3, 1),
		roll: Math.PI
	})
);

signs.Let = Sign.keyframed(
	{ },
	GESTURE_TIMING(signs.More.right[0]),
	GESTURE_TIMING(signs.More.left[0])
).map(frame => ({
	...frame,
	pointer: new Vector3(-1, 0, 0.2)
}));

signs.And = Sign.keyframed(
	{ pointer: new Vector3(-1, -1, 0, 0.3) },
	GESTURE_TIMING(onHead(new Vector3(0.5, -1, 0.3), 2))
).both;

signs.Or = Sign.keyframed(
	{
		hand: HandPosition.FIST,
		pointer: new Vector3(-1, 0.3, 1),
		ease: Interpolation.LINEAR
	},
	Sign.untimed(
		onChest(1.4, 1, 20),
		onChest(1.7, 1.5, 10)
	),
	Sign.untimed(
		onChest(-1, 0.5, 25),
		onChest(-1.3, 1, 15)
	)
).map(
	frame => ({
		...frame,
		roll: Math.PI * 0.6,
		pointer: new Vector3(-1, 0.3, 0)
	}),
	frame => ({ ...frame, roll: Math.PI * 0.5 })
).withTiming(Sign.createTiming(0.3, 0.3, 0.4));