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
	then(sign) {
		return Sign.sequence([this, sign]);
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