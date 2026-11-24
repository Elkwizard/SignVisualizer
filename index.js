title = `Sign Pictures`;

const positions = Object.values(HandPosition);
const TIME = 100;

scene.camera.position = new Vector3(0, -3, 50);
scene.camera.direction = Vector3.backward;

// let wristRoll = new Animatable(0, 50);

const body = new Body(Vector3.zero);
const pose = ArmPose.DEFAULT;

// const sign = Object.values(signs).at(-1);
// const sign = Sign.sequence([signs.Do, signs.Do, signs.Do, signs.Do]);
// const sign = Sign.sequence(Object.values(signs).reverse());
const sign = Sign.sequence(new Array(10).fill(Object.values(signs).at(-1)));
// const sign = Sign.sequence([
// 	signs.More,
// 	signs.Even,
// 	signs.Less,
// 	signs.Have,
// 	signs.Even,
// 	signs.Odd,
// 	// signs.Sense,
// 	signs.Big,
// 	signs.Small
// ]);

const renderedSign = Sign.sequence(
	[
		new Sign([Keyframe.linear(1, ArmPose.DEFAULT)]),
		sign,
		new Sign([Keyframe.linear(1, ArmPose.DEFAULT)]),
	]
);

intervals.continuous(time => {
	renderer.drawThrough(scene.camera, () => {
		scene.camera.position.z += Math.sign(mouse.wheelDelta) * 5;
		renderer.light(Color.GRAY).ambient();
		renderer.light(Color.GRAY).directional(new Vector3(-0.3, 1, -0.5).normalized);

		renderedSign.draw(body, (0.01 * time) % renderedSign.duration);

		if (keyboard.pressed("r")) {
			const distance = body.position.minus(scene.camera.position).mag;
			scene.camera.direction.rotateXZ(0.03);
			scene.camera.position = body.position.minus(scene.camera.direction.times(distance));
		}

		// const index = ~~(time / TIME) % positions.length;
		// const nextIndex = (index + 1) % positions.length;
		// const getCompleteShape = inx => completeHandShape(
		// 	HAND_POSITION_SHAPES.get(positions[inx])
		// );
		// const a = getCompleteShape(index);
		// const b = getCompleteShape(nextIndex);
		// const t = Interpolation.smooth((time % TIME) / TIME);
		// const shape = lerp(a, b, t);

		// const left = keyboard.released(" ");

		// const shoulderPosition = new Vector3(-10, 0, 0);
		// const wristPosition = new Vector3(...mouse.screen.minus(middle), 0)
		// 	.times(0.1);
		// wristRoll.target = keyboard.pressed("w") ? 1 : 0;
		// const wrist = makeWristShape(
		// 	wristPosition, Vector3.up, Vector3.left.times(left ? 1 : -1).rotateXZ(wristRoll.value),
		// 	new Vector3(-1, 0.1, -0.3),
		// 	left
		// );

		// arm(shoulderPosition, wrist);

		// renderer.drawThrough(wrist.transform, () => {
		// 	generalHand(shape, left);
		// });
		
		// ui.draw(Color.BLACK).text(Font.Arial40, positions[nextIndex].name, 10, 10);
	});
}, IntervalFunction.AFTER_UPDATE);