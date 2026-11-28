const getWristPosition = wrist => wrist.position.minus(
	wrist.pointer.normalized.times(PALM_HEIGHT)
);

const transformWrist = (wrist, matrix) => {
	const normalMatrix = Matrix3.normal(matrix);
	const fullWrist = fromSimpleWrist(wrist);

	return {
		...wrist,
		...toSimpleWrist({
			position: matrix.times(fullWrist.position),
			pointer: normalMatrix.times(fullWrist.pointer),
			thumb: normalMatrix.times(fullWrist.thumb),
			toElbow: fullWrist.toElbow
		})
	};
};

const normalizeAngle = angle => {
	const PI2 = Math.PI * 2;
	return (angle % PI2 + PI2) % PI2;
};

const getPointerFacing = wrist => wrist.pointer.normalized;
const getThumbFacing = wrist => fromSimpleWrist(wrist).thumb;
const getPalmFacing = wrist => getThumbFacing(wrist).cross(getPointerFacing(wrist));

const getWristInfo = ({ position, pointer, thumb, toElbow }, left) => {
	pointer = pointer.normalized;
	thumb = thumb.normalized;
	toElbow = toElbow.normalized;
	if (left) toElbow.y *= -1;

	const palm = pointer.cross(thumb).normalized;
	const rotate = new Matrix4(new Matrix3(pointer, thumb, palm));
	const translate = Matrix4.translation(position);
	const flip = Matrix4.rotation(Vector3.x(left ? 0 : Math.PI));
	const transform = Matrix4.mul([translate, rotate, flip]);
	
	return {
		transform, position, pointer, thumb, palm,
		toElbow: Matrix3.normal(transform).times(toElbow.normalized)
	};
};

const getSimpleWristInfo = (simple, left) => getWristInfo(
	fromSimpleWrist(simple), left
);

const fromSimpleWrist = ({ pointer, position, roll, toElbow }) => {	
	pointer = pointer.normalized;

	const unrolledThumb = Vector3.up.cross(pointer).normalized;
	const thumb = unrolledThumb.rotated(pointer.times(roll));

	return { position, pointer, thumb, toElbow };
};

const toSimpleWrist = ({ position, pointer, thumb, toElbow }) => {	
	const unrolledThumb = fromSimpleWrist({
		pointer, position, roll: 0
	}).thumb;
	
	const roll = unrolledThumb.angleTo(thumb, pointer).dot(pointer.normalized);

	return { position, pointer, roll, toElbow };
};

const rotateWrist = (wrist, angle, atWrist) => {
	const transform = Matrix4.rotation(angle).under(Matrix4.translation(
		atWrist ? getWristPosition(wrist) : wrist.position
	));
	const normal = Matrix3.normal(transform);
	
	const fullWrist = fromSimpleWrist(wrist);

	return {
		...wrist,
		...toSimpleWrist({
			position: transform.times(fullWrist.position),
			pointer: normal.times(fullWrist.pointer),
			thumb: normal.times(fullWrist.thumb),
			toElbow: fullWrist.toElbow
		})
	};
};

const addRoll = (wrist, roll, atWrist) => ({
	...rotateWrist(wrist, getPointerFacing(wrist).times(roll), atWrist),
	toElbow: wrist.toElbow?.rotatedYZ(-roll)
});

const addYaw = (wrist, yaw, atWrist) => ({
	...rotateWrist(wrist, getPalmFacing(wrist).times(yaw), atWrist),
	toElbow: wrist.toElbow?.rotatedXY(-yaw)
});

const addPitch = (wrist, pitch, atWrist) => ({
	...rotateWrist(wrist, getThumbFacing(wrist).times(pitch), atWrist),
	toElbow: wrist.toElbow?.rotatedXZ(-pitch)
});