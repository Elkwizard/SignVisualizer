title = `Sign Pictures`;

const lerp = (a, b, t) => {
	if (typeof a === "number")
		return Number.lerp(a, b, t);

	if (a && typeof a === "object") {
		if (Array.isArray(a))
			return a.map((v, i) => lerp(v, b[i], t));

		return Object.fromEntries(
			Object.entries(a)
				.map(([key, v]) => [key, lerp(v, b[key], t)])
		);
	}

	return t > 0.5 ? b : a;
};

const positions = Object.values(HandPosition);
const TIME = 100;

scene.camera.position = new Vector3(0, -3, -30);

// this is genuinely so much fun
// and also the entire reason for making the 3D hengine
// so this takes less than 200 lines of code

let wristRoll = new Animatable(0, 50);

intervals.continuous(time => {
	renderer.drawThrough(scene.camera, () => {
		renderer.light(Color.WHITE).default();

		const index = ~~(time / TIME) % positions.length;
		const nextIndex = (index + 1) % positions.length;
		const getCompleteShape = inx => completeHandShape(
			HAND_POSITION_SHAPES.get(positions[inx])
		);
		const a = getCompleteShape(index);
		const b = getCompleteShape(nextIndex);
		const t = Interpolation.smooth((time % TIME) / TIME);
		const shape = lerp(a, b, t);

		const left = keyboard.released(" ");

		const shoulderPosition = new Vector3(-10, 0, 0);
		const wristPosition = new Vector3(...mouse.screen.minus(middle), 0)
			.times(0.1);
		wristRoll.target = keyboard.pressed("w") ? 1 : 0;
		const wrist = makeWristShape(
			wristPosition, Vector3.up, Vector3.left.times(left ? 1 : -1).rotateXZ(wristRoll.value),
			new Vector3(-1, 0.1, -0.3),
			left
		);

		arm(shoulderPosition, wrist);

		renderer.drawThrough(wrist.transform, () => {
			generalHand(shape, left);
		});
		
		ui.draw(Color.BLACK).text(Font.Arial40, positions[nextIndex].name, 10, 10);
	});
}, IntervalFunction.AFTER_UPDATE);