class Sign {
	constructor(left, right = [...left]) {
		this.left = left;
		this.right = right;
		alignSequences(this.left, this.right);
		this.duration = durationOf(this.left);
	}
	get both() {
		return new Sign(this.right);
	}
	get backward() {
		return new Sign(
			reverseSequence(this.left),
			reverseSequence(this.right)
		);
	}
	mapPoses(fnLeft, fnRight = fnLeft) {
		const makeMapper = fn => frame => frame.withPose(
			fn(frame.pose)
		);
		return this.mapFrames(
			makeMapper(fnLeft),
			makeMapper(fnRight)
		);
	}
	mapFrames(fnLeft, fnRight = fnLeft) {
		return new Sign(
			this.left.map(fnLeft),
			this.right.map(fnRight)
		);
	}
	withHandShape(left, right = left) {
		const makeMapper = hand => pose => ArmPose.create(
			pose.wrist, hand
		);
		return this.mapPoses(
			makeMapper(left), makeMapper(right)
		);
	}
	then(sign) {
		return Sign.sequence([this, sign]);
	}
	for(duration) {
		const factor = duration / this.duration;
		return this.mapFrames(frame => frame.for(
			frame.duration * factor
		));
	}
	transformed(matrix) {
		const flip = Matrix4.scale(new Vector3(-1, 1, 1));
		return this.mapPoses(
			pose => pose.transformed(Matrix4.mulMatrices([
				flip,
				matrix,
				flip
			])),
			pose => pose.transformed(matrix)
		);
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
			([duration, pose]) => Keyframe.smooth(duration, pose)
		);
		return new Sign(
			framesOf(left),
			framesOf(right)
		);
	}
	static staticHands(hand, pointer, roll, left, right = left, rollOver = false) {
		const framesOf = (poses, left) => poses.map(
			([duration, position, currPointer = pointer, currRoll = roll]) => [
				duration, ArmPose.create(
					position, currPointer,
					currRoll + rollOver * left * Math.PI,
					hand
				)
			]
		);
		return Sign.smooth(framesOf(left, true), framesOf(right, false));
	}
	static gesture(hand, pointer, roll, ...positions) {
		return Sign.staticHands(
			hand, pointer, roll,
			[], positions.map(pos => [1, pos])
		).for(1);
	}
	static heldUp(hand, roll = 0) {
		return Sign.gesture(
			hand,
			new Vector3(0, -1, 0.1), roll,
			onChest(1.3, -1.5, 20)
		);
	}
}

const signs = { __proto__: null }; 

signs.Big = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-0.2, 0, 1), Math.PI / 2,
	[
		[0.2, atDistance("x", 1)],
		[0.8, atDistance("x", 4)],
	]
);

signs.Small = signs.Big.backward;

signs.More = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, 0.2, 0.5), Math.PI,
	[
		[0.2, atDistance("y", -1.2)],
		[0.8, atDistance("y", -4)],
	],
	[
		[0.2, atDistance("y", 0.1)],
		[0.8, atDistance("y", 2)],
	],
	true
);

signs.Less = signs.More.backward;

signs.Love = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-0.5, -0.5, -0.1), Math.PI / 2,
	[],
	[
		[0.3, onChest(-0.3, -0.4, 5)],
		[0.7, onChest(-0.3, -0.4, 0.4)]
	]
);

signs.Have = signs.Love.both;

signs.Feel = signs.Love.for(0.4).then(Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, -0.3, 0), Math.PI / 2,
	[],
	[
		[0.6, onChest(0.7, 0.4, 0.4)]
	]
));

signs.Sense = signs.Feel.withHandShape(HandPosition.CLAW);

signs.Do = Sign.smooth(
	[
		[0.3, ArmPose.create(
			atDistance("x", 1),
			new Vector3(-0.2, -0.2, 1), Math.PI,
			HandPosition.CUP
		)],
		[0.3, ArmPose.create(
			onChest(0.8, -1.2, 4),
			new Vector3(0.4, -1, -0.5), Math.PI,
			HandPosition.CUP
		)],
		[0.4, ArmPose.create(
			atDistance("x", 2),
			new Vector3(-0.2, -1, 1), Math.PI,
			HandPosition.FLAT
		)]
	]
);

signs.Not = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, -1, 0), 0,
	[[1, onChest(-0.5, -0.5, 5)]]
);

signs.Want = Sign.heldUp(HandPosition.CURVE, Math.PI / 2);
signs.To = Sign.heldUp(HandPosition.TWO);
signs.For = Sign.heldUp(HandPosition.FOUR);
signs.Even = Sign.sequence([
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.TWO, Math.PI),
	Sign.heldUp(HandPosition.FOUR, Math.PI)
]).for(1).both;
signs.Odd = Sign.sequence([
	Sign.heldUp(HandPosition.FIST, Math.PI),
	Sign.heldUp(HandPosition.ONE, Math.PI),
	Sign.heldUp(HandPosition.THREE, Math.PI),
	Sign.heldUp(HandPosition.FIVE, Math.PI)
]).for(1).both;

signs.It = Sign.heldUp(HandPosition.CROSSED);
signs.Be = Sign.heldUp(HandPosition.FLAT, Math.PI / 2);

signs.Back = Sign.gesture(
	HandPosition.THUMBS_UP,
	new Vector3(-1, -1, -0.1), 0,
	onChest(-0.8, -1.2, 10),
	onChest(-1, -1.4, 0)
);

{ // [Say] signs
	const SAY_START = onChest(0.6, -1.2, 8);

	const createSaySign = (...end) => Sign.staticHands(
		HandPosition.FLAT,
		Vector3.origin, 0,
		[],
		[
			[0.5, SAY_START, new Vector3(-0.2, -1, 0.2), 2],
			[0.5, ...end]
		]
	);

	signs.Say = createSaySign(
		onChest(1, 0, 30),
		new Vector3(0.1, 0, 1),
		Math.PI
	);
	signs.Tell = createSaySign(
		SAY_START.plus(Vector3.z(ARM_LENGTH * 0.6)),
		new Vector3(-0.2, -1, 0),
		Math.PI / 2
	);
	signs.Ask = createSaySign(
		onChest(1, -3, 15),
		new Vector3(-0.1, -1, 0),
		Math.PI / 2
	);
}

signs.I = Sign.gesture(
	HandPosition.THUMBS_UP,
	new Vector3(-1, -1, 0.5), 0,
	onChest(0.3, -0.2, 5)
);

signs.You = Sign.gesture(
	HandPosition.ONE,
	new Vector3(-0.2, 0, 1), 0,
	onChest(0.3, -0.4, 40)
);

signs.We = Sign.sequence([
	signs.You,
	signs.I,
	signs.You
]).for(1);

{ // [Know] signs
	const knowPointer = new Vector3(-0.9, -1, -0.2);
	const knowDir = new Vector3(0.4, -0.4, 0.4);

	signs.Think = Sign.gesture(
		HandPosition.WEAK_POINT,
		new Vector3(-1, -0.5, -0.3), 0,
		onHead(new Vector3(0.4, -0.1, 0.2), 2)
	);
	
	signs.Know = Sign.gesture(
		HandPosition.CUP,
		knowPointer, 0.5,
		onHead(knowDir, 1.1)
	);
	
	signs.Forget = signs.Know.then(Sign.gesture(
		HandPosition.FLAT,
		knowPointer, 0.5,
		onHead(knowDir, 3)
	).for(0.4)).for(1);
}

