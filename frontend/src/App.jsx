import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Outlet } from "react-router-dom";

import initializeAuth from "./utils/authInitializer";
import SocketProvider from "./features/chat/context/SocketProvider";

const App = () => {
	const dispatch = useDispatch();

	const isInitializing = useSelector(
		(state) => state.auth.isInitializing
	);

	useEffect(() => {
		initializeAuth(dispatch);
	}, [dispatch]);

	if (isInitializing) {
		return (
			<div className="flex min-h-screen items-center justify-center">
				<p className="text-gray-600">Restoring session...</p>
			</div>
		);
	}

	return (
		<SocketProvider>
			<Outlet />
		</SocketProvider>
	);
};

export default App;
