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
	static keyframed(global, keyframesLeft, keyframesRight = keyframesLeft) {
		const framesOf = (frames, left) => frames.map(
			frame => {
				const rollOffset = global.rollOver ? left * Math.PI : 0;
				return {
					in: frame.in ?? global.in ?? 0.5,
					out: frame.out ?? global.out ?? 0.5,
					ease: frame.ease ?? global.ease ?? Interpolation.smooth,
					position: frame.position ?? global.position,
					pointer: frame.pointer ?? global.pointer,
					roll: (frame.roll ?? global.roll ?? 0) + rollOffset,
					hand: frame.hand ?? global.hand ?? HandPosition.FLAT
				};
			}
		);

		return new Sign(
			framesOf(keyframesLeft, true),
			framesOf(keyframesRight, false)
		);
	}
	static staticHands(hand, pointer, roll, left, right = left, rollOver = false) {
		const transformFrame = ([duration, position, pointer, roll]) => ({
			in: 0,
			out: duration,
			position, pointer, roll
		});
		return Sign.keyframed(
			{ hand, pointer, roll, rollOver },
			left.map(transformFrame),
			right.map(transformFrame)
		);
	}
	static gesture(hand, pointer, roll, ...positions) {
		return Sign.keyframed(
			{ hand, pointer, roll },
			[],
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
}

const signs = { __proto__: null };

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
);

signs.Small = signs.Big.backward;

signs.More = Sign.keyframed(
	{
		pointer: new Vector3(-1, 0.2, 0.5),
		roll: Math.PI,
		rollOver: true
	},
	signs.Big.timing(
		atDistance("y", -1.2),
		atDistance("y", -4)
	),
	signs.Big.timing(
		atDistance("y", 0.1),
		atDistance("y", 2)
	)
);

signs.Less = signs.More.backward;

signs.Amount = signs.More
	.spun(-Math.PI / 4)
	.withHandShape(HandPosition.CLAW);

signs.Love = Sign.keyframed(
	{
		pointer: new Vector3(-0.5, -0.5, -0.1),
		roll: Math.PI / 2
	},
	[],
	Sign.createTiming(0.2, 0.3, 0.5)(
		onChest(-0.3, -0.4, 5),
		onChest(-0.3, -0.4, 0.4)
	)
);

// signs.Have = signs.Love.both;

// signs.Feel = signs.Love.for(0.4).then(Sign.staticHands(
// 	HandPosition.FLAT,
// 	new Vector3(-1, -0.3, 0), Math.PI / 2,
// 	[],
// 	[
// 		[0.6, onChest(0.7, 0.4, 0.4)]
// 	]
// ));

// signs.Sense = signs.Feel.withHandShape(HandPosition.CLAW);

// signs.Do = Sign.smooth(
// 	[
// 		[0.3, ArmPose.create(
// 			atDistance("x", 1),
// 			new Vector3(-0.2, -0.2, 1), Math.PI,
// 			HandPosition.CUP
// 		)],
// 		[0.3, ArmPose.create(
// 			onChest(0.8, -1.2, 4),
// 			new Vector3(0.4, -1, -0.5), Math.PI,
// 			HandPosition.CUP
// 		)],
// 		[0.4, ArmPose.create(
// 			atDistance("x", 2),
// 			new Vector3(-0.2, -1, 1), Math.PI,
// 			HandPosition.FLAT
// 		)]
// 	]
// );

// signs.Not = Sign.staticHands(
// 	HandPosition.FLAT,
// 	new Vector3(-1, -1, 0), 0,
// 	[[1, onChest(-0.5, -0.5, 5)]]
// );

// signs.Want = Sign.heldUp(HandPosition.CURVE, Math.PI / 2);
// signs.To = Sign.heldUp(HandPosition.TWO);
// signs.For = Sign.heldUp(HandPosition.FOUR);
// signs.Even = Sign.sequence([
// 	Sign.heldUp(HandPosition.FIST, Math.PI),
// 	Sign.heldUp(HandPosition.TWO, Math.PI),
// 	Sign.heldUp(HandPosition.FOUR, Math.PI)
// ]).for(1).both;
// signs.Odd = Sign.sequence([
// 	Sign.heldUp(HandPosition.FIST, Math.PI),
// 	Sign.heldUp(HandPosition.ONE, Math.PI),
// 	Sign.heldUp(HandPosition.THREE, Math.PI),
// 	Sign.heldUp(HandPosition.FIVE, Math.PI)
// ]).for(1).both;

// signs.It = Sign.heldUp(HandPosition.CROSSED);
// signs.Be = Sign.heldUp(HandPosition.FLAT, Math.PI / 2);

// signs.Back = Sign.gesture(
// 	HandPosition.THUMBS_UP,
// 	new Vector3(-1, -1, -0.1), 0,
// 	onChest(-0.8, -1.2, 10),
// 	onChest(-1, -1.4, 0)
// );

// { // [Say] signs
// 	const SAY_START = onChest(0.6, -1.2, 8);

// 	const createSaySign = (...end) => Sign.staticHands(
// 		HandPosition.FLAT,
// 		Vector3.origin, 0,
// 		[],
// 		[
// 			[0.5, SAY_START, new Vector3(-0.2, -1, 0.2), 2],
// 			[0.5, ...end]
// 		]
// 	);

// 	signs.Say = createSaySign(
// 		onChest(1, 0, 30),
// 		new Vector3(0.1, 0, 1),
// 		Math.PI
// 	);
// 	signs.Tell = createSaySign(
// 		SAY_START.plus(Vector3.z(ARM_LENGTH * 0.6)),
// 		new Vector3(-0.2, -1, 0),
// 		Math.PI / 2
// 	);
// 	signs.Ask = createSaySign(
// 		onChest(1, -3, 15),
// 		new Vector3(-0.1, -1, 0),
// 		Math.PI / 2
// 	);
// }

// signs.I = Sign.gesture(
// 	HandPosition.THUMBS_UP,
// 	new Vector3(-1, -1, 0.5), 0,
// 	onChest(0.3, -0.2, 5)
// );

// signs.You = Sign.gesture(
// 	HandPosition.ONE,
// 	new Vector3(-0.2, 0, 1), 0,
// 	onChest(0.3, -0.4, 40)
// );

// signs.We = Sign.sequence([
// 	signs.You,
// 	signs.I,
// 	signs.You
// ]).for(1);

// { // [Know] signs
// 	const knowPointer = new Vector3(-0.9, -1, -0.2);
// 	const knowDir = new Vector3(0.4, -0.4, 0.4);

// 	signs.Think = Sign.gesture(
// 		HandPosition.WEAK_POINT,
// 		new Vector3(-1, -0.5, -0.3), 0,
// 		onHead(new Vector3(0.4, -0.1, 0.2), 2)
// 	);

// 	signs.Autism = signs.Think.both;
	
// 	signs.Know = Sign.gesture(
// 		HandPosition.CUP,
// 		knowPointer, 0.5,
// 		onHead(knowDir, 1.1)
// 	);

// 	signs.Mind = signs.Know.both;
	
// 	signs.Forget = signs.Know.then(Sign.gesture(
// 		HandPosition.FLAT,
// 		knowPointer, 0.5,
// 		onHead(knowDir, 3)
// 	).for(0.4));
// }

