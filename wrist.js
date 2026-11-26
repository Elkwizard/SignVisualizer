const makeWristShape = (position, pointer, thumb, toElbow = Vector3.left) => ({
	position, pointer, thumb, toElbow
});

const getWristInfo = (position, pointer, thumb, toElbow, left) => {
	pointer = pointer.normalized;
	thumb = thumb.normalized;
	toElbow = toElbow.normalized;
	if (left) toElbow.y *= -1;

	const middle = pointer.cross(thumb);
	const rotate = new Matrix4(new Matrix3(
		pointer, thumb, middle
	));
	const translate = Matrix4.translation(position);
	const flip = Matrix4.rotation(Vector3.x(Math.PI));
	const transform = Matrix4.mulMatrices([
		translate,
		rotate,
		...(left ? [] : [flip])
	]);
	
	return {
		transform,
		position,
		pointer,
		thumb,
		middle,
		toElbow: Matrix3.normal(transform).times(toElbow.normalized),
		left
	};
};