import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import initializeAuth from "./utils/authInitializer";

const App = () => {
	const dispatch = useDispatch();

	const { user, isAuthenticated, isInitializing } = useSelector(
		(state) => state.auth
	);

	useEffect(() => {
		initializeAuth(dispatch);
	}, [dispatch]);

	if (isInitializing) {
		return (
			<div className="flex min-h-screen items-center justify-center">
				<p>Restoring session...</p>
			</div>
		);
	}

	return (
		<div className="flex min-h-screen items-center justify-center">
			<div className="text-center">
				<h1 className="text-3xl font-bold">cinqueChat</h1>

				{isAuthenticated ? (
					<p className="mt-3">
						Logged in as <strong>{user.username}</strong>
					</p>
				) : (
					<p className="mt-3">No active session. Please log in.</p>
				)}
			</div>
		</div>
	);
};

export default App;