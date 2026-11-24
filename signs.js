class Sign {
	constructor(left, right = [...left]) {
		this.left = left;
		this.right = right;
		alignSequences(this.left, this.right);
		this.duration = durationOf(this.left);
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
		)
	}
	withHandShape(left, right = left) {
		const makeMapper = hand => pose => ArmPose.create(
			hand, pose.wrist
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
	static staticHands(hand, pointing, roll, left, right = left, rollOver = false) {
		const framesOf = (poses, left) => poses.map(
			([duration, position]) => [
				duration, ArmPose.create(
					hand, simpleWrist(
						position, pointing, rollOver * left * Math.PI + roll
					)
				)
			]
		);
		return Sign.smooth(framesOf(left, true), framesOf(right, false));
	}
}

const signs = { __proto__: null }; 

signs.Big = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-0.2, 0, 1), Math.PI / 2,
	[
		[0.2, atDistance("x", 1.2)],
		[0.8, atDistance("x", 4)],
	]
);

signs.Small = signs.Big.backward;

signs.More = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, 0.2, 0.5), -Math.PI,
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
		[1, onChest(-0.3, -0.4, 0.4)]
	]
);

signs.Feel = signs.Love.for(0.4).then(Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, -0.3, 0), Math.PI / 2,
	[],
	[
		[0.6, onChest(0.7, 0.4, 0.4)]
	],
));

signs.Sense = signs.Feel.withHandShape(HandPosition.CLAW);