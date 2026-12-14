
import * as FileSystem from 'expo-file-system/legacy';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { io, Socket } from 'socket.io-client';

import { API_URL, API_BASE_URL } from '../../config/api';
import { apiRequest, getToken } from '../../lib/api';

type ChatUser = {
  _id: string;
  name?: string;
  image?: string;
};

type ChatMessage = {
  _id: string;
  matchId: string;
  senderId: string | ChatUser;
  receiverId: string | ChatUser;
  content: string;
  type?: 'text' | 'image' | 'video';
  mediaUrl?: string;
  createdAt: string;
  isRead?: boolean;
  isDelivered?: boolean;
  isDeletedForEveryone?: boolean;
  isEdited?: boolean;
};

type SocketDeletedEvent = {
  matchId: string;
  messageId: string;
  deletedBy: string;
};

const COLORS = {
  background: '#FAF5EF',
  white: '#FFFCF8',
  text: '#30252A',
  muted: '#8D7D78',
  coral: '#E65B70',
  border: '#EEE5DD',
  incoming: '#FFFFFF',
  outgoing: '#FCE8EA',
  soft: '#F7F1EB',
};

function getUserId(value: string | ChatUser | undefined): string {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id;
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ChatScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    matchId: string;
    name?: string;
    image?: string;
  }>();

  const matchId = String(params.matchId || '');
  const name = String(params.name || 'Your match');
  const image = String(params.image || '');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [typing, setTyping] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');

  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const addMessage = useCallback((incoming: ChatMessage) => {
    if (!incoming?._id) return;

    setMessages((current) => {
      const existingIndex = current.findIndex(
        (message) => message._id === incoming._id
      );

      if (existingIndex !== -1) {
        return current.map((message) =>
          message._id === incoming._id ? incoming : message
        );
      }

      return [...current, incoming];
    });
  }, []);

  const loadCurrentUser = useCallback(async () => {
    try {
      const data = await apiRequest('/profile/me');
      const userId = data.profile?._id || data.profile?.id;

      if (userId) {
        currentUserIdRef.current = String(userId);
      }
    } catch (error) {
      console.error('Unable to load current user:', error);
    }
  }, []);

  const loadMessages = useCallback(async () => {
    try {
      const data = await apiRequest(
        `/messages/${matchId}?page=1&limit=50`
      );

      const loadedMessages: ChatMessage[] = Array.isArray(data.messages)
        ? data.messages
        : [];

      const currentUserId = currentUserIdRef.current;

      setMessages(
        loadedMessages.filter((message) => {
          const deletedFor = (message as any).deletedFor || [];

          return !deletedFor.some((id: any) => {
            const deletedUserId =
              typeof id === 'string' ? id : id?._id;

            return String(deletedUserId) === String(currentUserId);
          });
        })
      );

      await apiRequest(`/messages/${matchId}/read`, {
        method: 'PATCH',
      });
    } catch (error: any) {
      Alert.alert(
        'Unable to open conversation',
        error.message || 'Please try again.',
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [matchId, router]);

  useEffect(() => {
    mountedRef.current = true;

    if (!matchId) {
      Alert.alert('Conversation unavailable', 'Invalid conversation.');
      router.back();
      return;
    }

    let socket: Socket | null = null;

    const startChat = async () => {
      await loadCurrentUser();

      if (!mountedRef.current) return;

      await loadMessages();

      if (!mountedRef.current) return;

      try {
        const token = await getToken();

        if (!token || !mountedRef.current) {
          setConnectionStatus('Offline');
          return;
        }

        socket = io(API_URL, {
          transports: ['websocket'],
          auth: { token },
          reconnection: true,
          reconnectionAttempts: 10,
          reconnectionDelay: 1000,
          timeout: 15000,
        });

        socketRef.current = socket;

        socket.on('connect', () => {
          if (!mountedRef.current) return;

          setConnectionStatus('Connected');

          socket?.emit(
            'chat:join',
            matchId,
            (result: { success: boolean; message: string }) => {
              if (!result?.success) {
                setConnectionStatus('Conversation unavailable');
                console.warn('Chat join failed:', result?.message);
              }
            }
          );
        });

        socket.on('disconnect', () => {
          if (mountedRef.current) {
            setConnectionStatus('Reconnecting...');
          }
        });

        socket.on('connect_error', (error) => {
          console.log('[Kindred Chat Socket]', error.message);

          if (mountedRef.current) {
            setConnectionStatus('Offline');
          }
        });

        socket.on('chat:new-message', (message: ChatMessage) => {
          if (!mountedRef.current || !message?._id) return;
          if (String(message.matchId) !== matchId) return;

          addMessage(message);

          const senderId = getUserId(message.senderId);

          if (senderId !== currentUserIdRef.current) {
            apiRequest(`/messages/${matchId}/read`, {
              method: 'PATCH',
            }).catch((error) => {
              console.error('Read receipt error:', error);
            });
          }
        });

        socket.on(
          'chat:user-typing',
          (data: { userId: string; isTyping: boolean }) => {
            if (!mountedRef.current) return;

            if (data.userId !== currentUserIdRef.current) {
              setTyping(Boolean(data.isTyping));
            }
          }
        );

        socket.on(
          'chat:message-delivered',
          (data: { matchId: string; messageIds: string[] }) => {
            if (String(data.matchId) !== matchId) return;

            setMessages((current) =>
              current.map((message) =>
                data.messageIds.includes(message._id)
                  ? { ...message, isDelivered: true }
                  : message
              )
            );
          }
        );

        socket.on(
          'chat:message-read',
          (data: { matchId: string; messageIds: string[] }) => {
            if (String(data.matchId) !== matchId) return;

            setMessages((current) =>
              current.map((message) =>
                data.messageIds.includes(message._id)
                  ? { ...message, isRead: true, isDelivered: true }
                  : message
              )
            );
          }
        );

        socket.on(
          'chat:message-deleted',
          (data: SocketDeletedEvent) => {
            if (String(data.matchId) !== matchId) return;

            setMessages((current) =>
              current.map((message) =>
                message._id === data.messageId
                  ? {
                      ...message,
                      content: 'This message was deleted',
                      mediaUrl: undefined,
                      isDeletedForEveryone: true,
                    }
                  : message
              )
            );
          }
        );

        socket.on(
          'chat:access-revoked',
          (data: { matchId: string; reason: string }) => {
            if (String(data.matchId) !== matchId) return;

            Alert.alert(
              'Conversation unavailable',
              'This conversation is no longer available.',
              [{ text: 'OK', onPress: () => router.back() }]
            );
          }
        );
      } catch (error) {
        console.error('Socket connection error:', error);
        if (mountedRef.current) setConnectionStatus('Offline');
      }
    };

    void startChat();

    return () => {
      mountedRef.current = false;

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      if (socket) {
        socket.emit('chat:leave', matchId);
        socket.removeAllListeners();
        socket.disconnect();
      }

      socketRef.current = null;
    };
  }, [matchId, loadCurrentUser, loadMessages, addMessage, router]);

  const sendMessage = async () => {
    const content = text.trim();

    if (!content || sending || loading) return;

    setSending(true);
    setText('');

    try {
      const data = await apiRequest(`/messages/${matchId}`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          clientMessageId: `${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 10)}`,
        }),
      });

      if (data.data) addMessage(data.data);

      socketRef.current?.emit('chat:typing', matchId, false);
    } catch (error: any) {
      setText(content);

      Alert.alert(
        'Message not sent',
        error.message || 'Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const sendImage = async () => {
  if (uploadingImage || loading) return;

  try {
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Photo permission required',
        'Allow Kindred to access your photos to share an image.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];

    setUploadingImage(true);

    const token = await getToken();

    if (!token) {
      throw new Error('Your session has expired. Please log in again.');
    }

    const uploadResult = await FileSystem.uploadAsync(
      `${API_BASE_URL}/messages/${matchId}/media`,
      asset.uri,
      {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: 'media',
        mimeType: asset.mimeType || 'image/jpeg',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        parameters: {
          content: '',
          clientMessageId: `image-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        },
      }
    );

    let data: any;

    try {
      data = JSON.parse(uploadResult.body);
    } catch {
      throw new Error('The server returned an invalid upload response.');
    }

    if (
      uploadResult.status < 200 ||
      uploadResult.status >= 300 ||
      !data.success
    ) {
      throw new Error(
        data.message || 'Unable to upload this image.'
      );
    }

    if (data.data) {
      addMessage(data.data);
    }
  } catch (error: any) {
    Alert.alert(
      'Image not sent',
      error.message || 'Unable to share this image.'
    );
  } finally {
    if (mountedRef.current) {
      setUploadingImage(false);
    }
  }
};

  const handleTyping = (value: string) => {
    setText(value);

    const socket = socketRef.current;

    if (!socket?.connected) return;

    socket.emit('chat:typing', matchId, value.trim().length > 0);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing', matchId, false);
    }, 1800);
  };

  const deleteMessageForMe = async (message: ChatMessage) => {
    try {
      await apiRequest(
        `/messages/${message._id}/delete-for-me`,
        { method: 'DELETE' }
      );

      setMessages((current) =>
        current.filter((item) => item._id !== message._id)
      );
    } catch (error: any) {
      Alert.alert(
        'Unable to delete',
        error.message || 'Please try again.'
      );
    }
  };

  const deleteMessageForEveryone = async (message: ChatMessage) => {
    try {
      await apiRequest(
        `/messages/${message._id}/delete-for-everyone`,
        { method: 'DELETE' }
      );

      setMessages((current) =>
        current.map((item) =>
          item._id === message._id
            ? {
                ...item,
                content: 'This message was deleted',
                mediaUrl: undefined,
                isDeletedForEveryone: true,
              }
            : item
        )
      );
    } catch (error: any) {
      Alert.alert(
        'Unable to delete',
        error.message || 'Please try again.'
      );
    }
  };

  const showMessageOptions = (message: ChatMessage) => {
    if (message.isDeletedForEveryone) return;

    const isMine =
      getUserId(message.senderId) === currentUserIdRef.current;

    const buttons: any[] = [
      {
        text: 'Delete for me',
        onPress: () => {
          void deleteMessageForMe(message);
        },
      },
    ];

    if (isMine) {
      buttons.push({
        text: 'Delete for everyone',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Delete for everyone?',
            'This message will be removed from both participants’ chats.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  void deleteMessageForEveryone(message);
                },
              },
            ]
          );
        },
      });
    }

    buttons.push({ text: 'Cancel', style: 'cancel' });

    Alert.alert('Message options', 'Choose an action', buttons);
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isMine =
      getUserId(item.senderId) === currentUserIdRef.current;

    const deleted = Boolean(item.isDeletedForEveryone);

    return (
      <View
        style={[
          styles.messageRow,
          isMine ? styles.myMessageRow : styles.theirMessageRow,
        ]}
      >
        <Pressable
          onLongPress={() => showMessageOptions(item)}
          delayLongPress={450}
          style={[
            styles.messageBubble,
            isMine ? styles.myBubble : styles.theirBubble,
            deleted && styles.deletedBubble,
          ]}
        >
          {deleted ? (
            <Text style={styles.deletedMessage}>
              This message was deleted
            </Text>
          ) : (
            <>
              {item.type === 'image' && item.mediaUrl ? (
                <Image
                  source={{ uri: item.mediaUrl }}
                  style={styles.sharedImage}
                  resizeMode="cover"
                />
              ) : null}

              {!!item.content && (
                <Text
                  style={[
                    styles.messageText,
                    isMine && styles.myMessageText,
                  ]}
                >
                  {item.content}
                </Text>
              )}
            </>
          )}

          <View style={styles.messageFooter}>
            <Text
              style={[
                styles.messageTime,
                isMine && styles.myMessageTime,
              ]}
            >
              {formatTime(item.createdAt)}
              {item.isEdited && !deleted ? ' · edited' : ''}
            </Text>

            {isMine && !deleted && (
              <Text style={styles.readStatus}>
                {item.isRead ? '✓✓' : item.isDelivered ? '✓✓' : '✓'}
              </Text>
            )}
          </View>
        </Pressable>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>

          {image ? (
            <Image source={{ uri: image }} style={styles.headerAvatar} />
          ) : (
            <View style={styles.headerAvatarPlaceholder}>
              <Text style={styles.headerAvatarLetter}>
                {name.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}

          <View style={styles.headerInfo}>
            <Text style={styles.headerName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.connectionText}>
              {connectionStatus}
            </Text>
          </View>
        </View>

        <View style={styles.conversation}>
          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={COLORS.coral} />
              <Text style={styles.loadingText}>
                Loading conversation...
              </Text>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item._id}
              renderItem={renderMessage}
              contentContainerStyle={styles.messageList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              onContentSizeChange={() =>
                listRef.current?.scrollToEnd({ animated: true })
              }
              ListEmptyComponent={
                <View style={styles.emptyChat}>
                  <Text style={styles.emptyHeart}>♡</Text>
                  <Text style={styles.emptyTitle}>
                    Say hello to {name}.
                  </Text>
                  <Text style={styles.emptyText}>
                    Every good connection starts somewhere.
                  </Text>
                </View>
              }
            />
          )}
        </View>

        {typing && (
          <View style={styles.typingBanner}>
            <View style={styles.typingDots}>
              <View style={styles.typingDot} />
              <View style={styles.typingDot} />
              <View style={styles.typingDot} />
            </View>
            <Text style={styles.typingText}>
              {name} is typing...
            </Text>
          </View>
        )}

        <View style={styles.inputArea}>
          <Pressable
            style={styles.attachButton}
            onPress={sendImage}
            disabled={loading || uploadingImage || sending}
          >
            {uploadingImage ? (
              <ActivityIndicator color={COLORS.coral} size="small" />
            ) : (
              <Text style={styles.attachIcon}>＋</Text>
            )}
          </Pressable>

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={handleTyping}
            placeholder="Write something meaningful..."
            placeholderTextColor="#A99B91"
            multiline
            maxLength={5000}
            editable={!loading && !sending && !uploadingImage}
            textAlignVertical="center"
            blurOnSubmit={false}
          />

          <Pressable
            style={[
              styles.sendButton,
              (!text.trim() || sending) && styles.sendDisabled,
            ]}
            onPress={sendMessage}
            disabled={!text.trim() || sending || loading || uploadingImage}
          >
            {sending ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.sendIcon}>↑</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    minHeight: 70,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  backButton: {
    width: 35,
    height: 42,
    justifyContent: 'center',
  },
  backIcon: {
    color: COLORS.text,
    fontSize: 37,
    lineHeight: 40,
  },
  headerAvatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    marginLeft: 5,
  },
  headerAvatarPlaceholder: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#FCE8EA',
    marginLeft: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarLetter: {
    color: COLORS.coral,
    fontSize: 18,
    fontWeight: '800',
  },
  headerInfo: {
    flex: 1,
    marginLeft: 11,
  },
  headerName: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  connectionText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },
  conversation: {
    flex: 1,
  },
  messageList: {
    paddingHorizontal: 15,
    paddingTop: 20,
    paddingBottom: 14,
    flexGrow: 1,
  },
  messageRow: {
    width: '100%',
    marginBottom: 10,
  },
  myMessageRow: {
    alignItems: 'flex-end',
  },
  theirMessageRow: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '82%',
    minWidth: 75,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 7,
  },
  myBubble: {
    backgroundColor: COLORS.outgoing,
    borderBottomRightRadius: 5,
  },
  theirBubble: {
    backgroundColor: COLORS.incoming,
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deletedBubble: {
    backgroundColor: '#F0EBE6',
    borderWidth: 0,
  },
  messageText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 21,
  },
  myMessageText: {
    color: '#49363A',
  },
  deletedMessage: {
    color: '#A18F89',
    fontSize: 13,
    fontStyle: 'italic',
  },
  sharedImage: {
    width: 220,
    height: 220,
    borderRadius: 13,
    marginBottom: 5,
    backgroundColor: '#EEE5DD',
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 5,
    gap: 5,
  },
  messageTime: {
    color: COLORS.muted,
    fontSize: 9,
  },
  myMessageTime: {
    color: '#A47C83',
  },
  readStatus: {
    color: COLORS.coral,
    fontSize: 10,
    fontWeight: '800',
  },
  typingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingVertical: 8,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  typingDots: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    gap: 3,
  },
  typingDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.coral,
  },
  typingText: {
    color: COLORS.muted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 9,
  },
  attachButton: {
    width: 43,
    height: 46,
    borderRadius: 15,
    backgroundColor: COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachIcon: {
    color: COLORS.coral,
    fontSize: 29,
    fontWeight: '500',
    marginTop: -2,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: 18,
    backgroundColor: COLORS.soft,
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  sendButton: {
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: COLORS.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: 0.45,
  },
  sendIcon: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    marginTop: -2,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 12,
  },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 25,
    minHeight: 300,
  },
  emptyHeart: {
    color: COLORS.coral,
    fontSize: 60,
    marginBottom: 10,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 7,
  },
});
