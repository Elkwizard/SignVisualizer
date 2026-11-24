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
	mapPoses(fn) {
		return this.mapFrames(
			frame => frame.withPose(fn(frame.pose))
		);
	}
	mapFrames(fn) {
		const map = hand => hand.map(
			frame => fn(frame)
		);
		return new Sign(
			map(this.left),
			map(this.right)
		)
	}
	withHandPosition(hand) {
		return this.mapPoses(pose => ArmPose.create(
			hand, pose.wrist
		));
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
	static staticHands(hand, pointing, left, right = left) {
		const framesOf = poses => poses.map(
			([duration, position]) => [
				duration, ArmPose.create(
					hand, simpleWrist(
						position, pointing
					)
				)
			]
		);
		return Sign.smooth(framesOf(left), framesOf(right));
	}
}

const signs = { __proto__: null }; 

signs.Big = Sign.staticHands(
	HandPosition.MITTEN,
	new Vector3(-0.2, 0, 1),
	[
		[0.2, atDistance("x", 1.5)],
		[0.8, atDistance("x", 4)],
	]
);

signs.Small = signs.Big.backward;

signs.Love = Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-0.5, -0.5, -0.1),
	[
		[1, onChest(-0.3, -0.4, 0.4)]
	],
	[]
);

signs.Feel = signs.Love.then(Sign.staticHands(
	HandPosition.FLAT,
	new Vector3(-1, -0.3, 0),
	[
		[1, onChest(0.7, 0.4, 0.4)]
	],
	[]
)).for(1);

signs.Sense = signs.Feel.withHandPosition(HandPosition.CLAW);