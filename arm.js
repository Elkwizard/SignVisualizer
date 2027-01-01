const FORE_ARM_LENGTH = PALM_HEIGHT * 3.4;
const UPPER_ARM_LENGTH = FORE_ARM_LENGTH * 1.2;
const ARM_LENGTH = FORE_ARM_LENGTH + UPPER_ARM_LENGTH;

const FORE_ARM_WIDTH = 3;
const UPPER_ARM_WIDTH = 4;
const SHOULDER_RADIUS = UPPER_ARM_WIDTH * 0.6;
const FORE_ARM_COLOR = Color.WHITE; //PURPLE
const UPPER_ARM_COLOR = Color.WHITE; //PURPLE

const getElbow = (shoulder, wrist) => {
	const trueWrist = getWristPosition(wrist);

	const toWrist = trueWrist.minus(shoulder);
	const A = UPPER_ARM_LENGTH;
	const B = FORE_ARM_LENGTH;
	const L = toWrist.mag;
	const wristDir = toWrist.normalized;
	const projElbow = (A ** 2 - B ** 2 + L ** 2) / (2 * L);
	const altitude = Math.sqrt(Math.max(0, A ** 2 - projElbow ** 2));
	const elbowCenter = shoulder.plus(wristDir.normalized.times(projElbow));

	const elbowDir = wristDir.cross(wristDir.cross(wrist.toElbow)).normalized;
	
	return elbowCenter.plus(elbowDir.times(-altitude));
};

// analytically solved the elbow constraint

const arm = (shoulder, wrist) => {
	// renderer.stroke(Color.ORANGE, 0.2).arrow(wrist.position, wrist.position.plus(wrist.toElbow.times(5)));

	const trueWrist = getWristPosition(wrist);
	const optimalElbow = trueWrist.plus(wrist.toElbow.times(FORE_ARM_LENGTH));
	// renderer.stroke(FORE_ARM_COLOR, FORE_ARM_WIDTH).line(trueWrist, optimalElbow);
	// renderer.stroke(UPPER_ARM_COLOR, UPPER_ARM_WIDTH).line(optimalElbow, shoulder);
	// return;

	const elbow = getElbow(shoulder, wrist);

	renderer.stroke(FORE_ARM_COLOR, FORE_ARM_WIDTH).line(trueWrist, elbow);
	renderer.draw(JOINT_COLOR).sphere(elbow, UPPER_ARM_WIDTH / 2);
	renderer.stroke(UPPER_ARM_COLOR, UPPER_ARM_WIDTH).line(shoulder, elbow);
	renderer.draw(JOINT_COLOR).sphere(shoulder, SHOULDER_RADIUS);
};